-- Vehicles carry passengers for free: a motorcycle's driver, or a car's driver and one more.
-- Each company sets the number per service (service_rates.free_passengers). The fare is waived up to the
-- cheapest class on the trip, so a passenger who upgrades pays the difference. The first passengers on the
-- reservation get the free places. Mirrors freePassengerSlots() and fareWithVehicle() in TS.

alter table public.service_rates
  add column free_passengers smallint not null default 0 check (free_passengers between 0 and 10);
alter table public.tickets add column free_with_vehicle boolean not null default false;

-- Provisional defaults until each company confirms its rule.
update public.service_rates set free_passengers = 1 where name in ('Bicycle', 'Motorcycle', 'Motorized Tricycle', 'Tricycle');
update public.service_rates set free_passengers = 2 where name in ('Car', 'Truck');

create function private.free_passenger_slots(p_services jsonb) returns integer
language sql
stable
set search_path = ''
as $$
  select coalesce(sum(r.free_passengers * coalesce((s ->> 'quantity')::integer, 1)), 0)::integer
  from jsonb_array_elements(coalesce(p_services, '[]')) s
  join public.service_rates r on r.id = (s ->> 'service_rate_id')::uuid;
$$;
revoke all on function private.free_passenger_slots(jsonb) from public, anon, authenticated;

-- A discounted fare less the same-discount fare of the cheapest class that sails on this trip.
create function private.fare_with_vehicle(p_trip_id uuid, p_discount_type_id uuid, p_fare integer) returns integer
language sql
stable
set search_path = ''
as $$
  select greatest(p_fare - coalesce((
    select private.apply_discount(min(f.price_centavos), (select d.percent from public.discount_types d where d.id = p_discount_type_id))
    from public.trips t
    join public.trip_seat_counts c on c.trip_id = t.id
    join public.fares f on f.route_id = t.route_id and f.class_id = c.class_id
    where t.id = p_trip_id), 0), 0);
$$;
revoke all on function private.fare_with_vehicle(uuid, uuid, integer) from public, anon, authenticated;

create or replace function public.quote_reservation(p_trip_id uuid, p_passengers jsonb, p_services jsonb default '[]')
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_trip public.trips;
  v_p jsonb;
  v_q record;
  v_lines jsonb := '[]';
  v_svc_lines jsonb := '[]';
  v_svc jsonb;
  v_rate public.service_rates;
  v_total integer := 0;
  v_free integer;
  v_n integer := 0;
  v_included boolean;
begin
  if v_uid is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into v_trip from public.trips where id = p_trip_id;
  if not found then raise exception 'No such trip'; end if;
  perform private.check_reservation_input(v_trip, p_passengers, p_services);
  v_free := private.free_passenger_slots(p_services);
  for v_p in select * from jsonb_array_elements(p_passengers) loop
    if not exists (select 1 from public.travelers where id = (v_p ->> 'traveler_id')::uuid and account_id = v_uid) then
      raise exception 'Traveler not found';
    end if;
    select * into v_q from private.quote_ticket(p_trip_id, (v_p ->> 'class_id')::uuid, (v_p ->> 'traveler_id')::uuid);
    v_n := v_n + 1;
    v_included := v_n <= v_free;
    if v_included then v_q.fare := private.fare_with_vehicle(p_trip_id, v_q.discount_type_id, v_q.fare); end if;
    v_lines := v_lines || jsonb_build_object(
      'traveler_id', v_p ->> 'traveler_id', 'class_id', v_p ->> 'class_id', 'base_fare', v_q.base_fare,
      'fare', v_q.fare, 'discount_code', v_q.discount_code, 'age', v_q.age, 'dropped_reason', v_q.dropped_reason,
      'free_with_vehicle', v_included);
    v_total := v_total + v_q.fare;
  end loop;
  for v_svc in select * from jsonb_array_elements(coalesce(p_services, '[]')) loop
    select * into v_rate from public.service_rates where id = (v_svc ->> 'service_rate_id')::uuid;
    v_svc_lines := v_svc_lines || jsonb_build_object('service_rate_id', v_rate.id, 'name', v_rate.name,
      'quantity', coalesce((v_svc ->> 'quantity')::integer, 1), 'price', v_rate.price_centavos);
    v_total := v_total + v_rate.price_centavos * coalesce((v_svc ->> 'quantity')::integer, 1);
  end loop;
  return jsonb_build_object('passengers', v_lines, 'services', v_svc_lines, 'total', v_total);
end;
$$;

create or replace function public.create_reservation(p_trip_id uuid, p_passengers jsonb, p_services jsonb default '[]')
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_profile public.profiles;
  v_trip public.trips;
  v_res_id uuid;
  v_p jsonb;
  v_traveler public.travelers;
  v_q record;
  v_seen uuid[] := '{}';
  v_total integer := 0;
  v_free integer;
  v_n integer := 0;
  v_included boolean;
begin
  if v_uid is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into v_profile from public.profiles where id = v_uid;
  if v_profile.suspended then
    raise exception 'Your account is suspended from reserving until an admin reviews it' using errcode = '42501';
  end if;

  select * into v_trip from public.trips where id = p_trip_id for update;
  if not found then raise exception 'No such trip'; end if;
  if v_trip.status <> 'scheduled' or v_trip.departs_at <= now() + interval '30 minutes' then
    raise exception 'This trip is no longer open for reservations';
  end if;
  perform private.check_reservation_input(v_trip, p_passengers, p_services);

  insert into public.reservations (account_id, trip_id, source, created_by, expires_at)
  values (v_uid, p_trip_id, 'app', v_uid, v_trip.departs_at - interval '30 minutes')
  returning id into v_res_id;

  v_free := private.free_passenger_slots(p_services);

  for v_p in select * from jsonb_array_elements(p_passengers) loop
    select * into v_traveler from public.travelers
    where id = (v_p ->> 'traveler_id')::uuid and account_id = v_uid;
    if not found then raise exception 'Traveler not found'; end if;
    if v_traveler.id = any (v_seen) then raise exception 'A traveler can only be added once'; end if;
    v_seen := v_seen || v_traveler.id;
    select * into v_q from private.quote_ticket(p_trip_id, (v_p ->> 'class_id')::uuid, v_traveler.id);
    v_n := v_n + 1;
    v_included := v_n <= v_free;
    if v_included then v_q.fare := private.fare_with_vehicle(p_trip_id, v_q.discount_type_id, v_q.fare); end if;
    begin
      insert into public.tickets (trip_id, reservation_id, traveler_id, full_name, address, age, contact_number,
                                  class_id, discount_type_id, fare_centavos, entered_by, free_with_vehicle)
      values (p_trip_id, v_res_id, v_traveler.id, v_traveler.full_name, v_traveler.address, v_q.age,
              v_traveler.contact_number, (v_p ->> 'class_id')::uuid, v_q.discount_type_id, v_q.fare, v_uid, v_included);
    exception when check_violation then
      raise exception 'Not enough seats left in that class' using errcode = 'P0001';
    end;
    v_total := v_total + v_q.fare;
  end loop;

  v_total := v_total + private.add_reservation_services(v_res_id, p_services);
  update public.reservations set total_centavos = v_total where id = v_res_id;
  return v_res_id;
end;
$$;

create or replace function public.create_walk_in(p_trip_id uuid, p_passengers jsonb, p_services jsonb default '[]')
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_trip public.trips;
  v_res_id uuid;
  v_p jsonb;
  v_base integer;
  v_disc public.discount_types;
  v_regular public.discount_types;
  v_age integer;
  v_fare integer;
  v_total integer := 0;
  v_free integer;
  v_n integer := 0;
  v_included boolean;
begin
  if not private.is_staff() then raise exception 'Staff only' using errcode = '42501'; end if;
  select * into v_trip from public.trips where id = p_trip_id for update;
  if not found or v_trip.company_id is distinct from private.my_company() then raise exception 'No such trip'; end if;
  if v_trip.status not in ('scheduled', 'boarding') then raise exception 'The trip is %', v_trip.status; end if;
  perform private.check_reservation_input(v_trip, p_passengers, p_services);
  select * into v_regular from public.discount_types where code = 'regular' and company_id = v_trip.company_id;

  insert into public.reservations (trip_id, source, status, created_by)
  values (p_trip_id, 'walk_in', 'issued', v_uid)
  returning id into v_res_id;

  v_free := private.free_passenger_slots(p_services);

  for v_p in select * from jsonb_array_elements(p_passengers) loop
    if coalesce(trim(v_p ->> 'full_name'), '') = '' then raise exception 'Enter each passenger''s name'; end if;
    v_age := (v_p ->> 'age')::integer;
    if v_age is null or v_age not between 0 and 130 then raise exception 'Enter each passenger''s age'; end if;
    select f.price_centavos into v_base from public.fares f
    where f.route_id = v_trip.route_id and f.class_id = (v_p ->> 'class_id')::uuid;
    if v_base is null then raise exception 'No fare for that class on this route'; end if;
    select * into v_disc from public.discount_types
    where id = coalesce((v_p ->> 'discount_type_id')::uuid, v_regular.id) and company_id = v_trip.company_id;
    if not found then raise exception 'Unknown discount'; end if;
    if v_disc.min_age is not null and v_age < v_disc.min_age then
      raise exception '% must be at least % for the % fare', v_p ->> 'full_name', v_disc.min_age, v_disc.name;
    end if;
    v_fare := private.apply_discount(v_base, v_disc.percent);
    v_n := v_n + 1;
    v_included := v_n <= v_free;
    if v_included then v_fare := private.fare_with_vehicle(p_trip_id, v_disc.id, v_fare); end if;
    begin
      insert into public.tickets (trip_id, reservation_id, full_name, address, age, contact_number, class_id,
                                  discount_type_id, fare_centavos, status, entered_by, issued_by, issued_at, free_with_vehicle)
      values (p_trip_id, v_res_id, trim(v_p ->> 'full_name'), coalesce(trim(v_p ->> 'address'), ''), v_age,
              nullif(trim(v_p ->> 'contact_number'), ''), (v_p ->> 'class_id')::uuid, v_disc.id, v_fare,
              'issued', v_uid, v_uid, now(), v_included);
    exception when check_violation then
      raise exception 'Not enough seats left in that class' using errcode = 'P0001';
    end;
    v_total := v_total + v_fare;
  end loop;

  v_total := v_total + private.add_reservation_services(v_res_id, p_services);
  update public.reservations set total_centavos = v_total where id = v_res_id;
  return v_res_id;
end;
$$;

create or replace function private.refresh_traveler_tickets(p_traveler_id uuid) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_t record;
  v_q record;
  v_res uuid[] := '{}';
  v_r uuid;
begin
  for v_t in
    select tk.id, tk.trip_id, tk.class_id, tk.reservation_id, tk.free_with_vehicle, tr.full_name, tr.address, tr.contact_number
    from public.tickets tk
    join public.trips t on t.id = tk.trip_id
    join public.travelers tr on tr.id = tk.traveler_id
    where tk.traveler_id = p_traveler_id and tk.status = 'reserved' and t.departs_at > now()
  loop
    select * into v_q from private.quote_ticket(v_t.trip_id, v_t.class_id, p_traveler_id);
    if v_t.free_with_vehicle then
      v_q.fare := private.fare_with_vehicle(v_t.trip_id, v_q.discount_type_id, v_q.fare);
    end if;
    update public.tickets
    set full_name = v_t.full_name, address = v_t.address, contact_number = v_t.contact_number,
        age = v_q.age, discount_type_id = v_q.discount_type_id, fare_centavos = v_q.fare
    where id = v_t.id;
    v_res := v_res || v_t.reservation_id;
  end loop;
  foreach v_r in array v_res loop
    perform private.recompute_reservation_total(v_r);
  end loop;
end;
$$;

create or replace function public.booth_scan(p_token text) returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_token text := btrim(p_token, E' \t\r\n');
  v_parts text[];
  v_payload jsonb;
  v_res public.reservations;
  v_trip public.trips;
  v_action text;
  v_message text;
begin
  if not private.is_staff() then raise exception 'Staff only' using errcode = '42501'; end if;

  v_parts := string_to_array(v_token, '.');
  if array_length(v_parts, 1) is distinct from 3 or v_parts[1] <> 'BK1'
     or v_parts[2] !~ '^[A-Za-z0-9_-]+$' or v_parts[3] !~ '^[A-Za-z0-9_-]+$' then
    return jsonb_build_object('ok', false, 'reason', 'malformed', 'message', 'This is not a barKode QR code.');
  end if;
  if private.qr_hmac(v_parts[1] || '.' || v_parts[2]) <> v_parts[3] then
    return jsonb_build_object('ok', false, 'reason', 'bad_signature',
      'message', 'Refused: this code was edited or not made by barKode.');
  end if;
  begin
    v_payload := convert_from(private.base64url_decode(v_parts[2]), 'UTF8')::jsonb;
  exception when others then
    return jsonb_build_object('ok', false, 'reason', 'malformed', 'message', 'The code could not be read.');
  end;

  select * into v_res from public.reservations where id = (v_payload ->> 'r')::uuid;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'not_found', 'message', 'Reservation not found.');
  end if;
  if v_res.company_id is distinct from private.my_company() then
    return jsonb_build_object('ok', false, 'reason', 'other_company',
      'message', 'Refused: this ticket is for another ferry company.');
  end if;
  select * into v_trip from public.trips where id = v_res.trip_id;

  if v_res.status = 'reserved' and v_res.expires_at > now() then
    v_action := 'issue';
    v_message := 'Valid reservation: take payment and issue the tickets.';
  elsif v_res.status = 'issued'
        and exists (select 1 from public.tickets where reservation_id = v_res.id and status = 'issued') then
    v_action := 'board';
    v_message := 'Tickets issued: board the passengers.';
  else
    v_action := null;
    v_message := case
      when v_res.status = 'cancelled' then 'Refused: this reservation was cancelled.'
      when v_res.status = 'expired' or (v_res.status = 'reserved' and v_res.expires_at <= now())
        then 'Refused: this reservation expired unpaid.'
      when v_res.status = 'completed' then 'Refused: this trip is already completed.'
      else 'Refused: these tickets were already used for boarding.'
    end;
  end if;
  if v_action is not null and v_trip.status in ('departed', 'arrived', 'cancelled') then
    v_action := null;
    v_message := format('Refused: the trip is %s.', v_trip.status);
  end if;

  return jsonb_build_object(
    'ok', v_action is not null,
    'reason', case when v_action is null then 'not_usable' end,
    'message', v_message,
    'action', v_action,
    -- Details come from the current database rows; the signed payload proves the code is genuine.
    'payload', v_payload,
    'reservation', jsonb_build_object('id', v_res.id, 'status', v_res.status, 'source', v_res.source,
      'total', v_res.total_centavos, 'trip_id', v_res.trip_id, 'departs_at', v_trip.departs_at,
      'trip_status', v_trip.status,
      'payload_total_matches', (v_payload ->> 'T')::integer = v_res.total_centavos),
    'tickets', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', tk.id, 'full_name', tk.full_name, 'address', tk.address, 'age', tk.age,
        'contact_number', tk.contact_number, 'class', c.name, 'discount', d.name, 'discount_code', d.code,
        'fare', tk.fare_centavos, 'free_with_vehicle', tk.free_with_vehicle, 'status', tk.status, 'traveler_id', tk.traveler_id,
        'id_status', tr.id_status, 'verified_id_type', tr.verified_id_type,
        'id_photo_path', (select v.id_photo_path from public.id_verifications v
                          where v.traveler_id = tk.traveler_id order by v.created_at desc limit 1)
      ) order by tk.created_at, tk.id), '[]')
      from public.tickets tk
      join public.accommodation_classes c on c.id = tk.class_id
      join public.discount_types d on d.id = tk.discount_type_id
      left join public.travelers tr on tr.id = tk.traveler_id
      where tk.reservation_id = v_res.id and tk.status <> 'cancelled'),
    'services', (
      select coalesce(jsonb_agg(jsonb_build_object('name', s.name, 'quantity', s.quantity,
        'plate_number', s.plate_number, 'price', s.price_centavos) order by s.created_at), '[]')
      from public.reservation_services s where s.reservation_id = v_res.id)
  );
end;
$$;
