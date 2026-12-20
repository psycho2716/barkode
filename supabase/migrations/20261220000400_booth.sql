-- Phase 4: booth check-in, boarding and walk-ins. Staff only.

-- Verify a scanned QR token and say what the booth can do with it.
-- Returns {ok, reason, message, action ('issue' | 'board' | null), payload, reservation, tickets, services}.
create function public.booth_scan(p_token text) returns jsonb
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
        'fare', tk.fare_centavos, 'status', tk.status, 'traveler_id', tk.traveler_id,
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

-- Payment taken: mark the reservation's tickets issued.
create function public.issue_reservation(p_reservation_id uuid) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_res public.reservations;
begin
  if not private.is_staff() then raise exception 'Staff only' using errcode = '42501'; end if;
  select * into v_res from public.reservations where id = p_reservation_id for update;
  if not found then raise exception 'Reservation not found'; end if;
  if v_res.status <> 'reserved' or v_res.expires_at <= now() then
    raise exception 'This reservation can''t be issued (it is %)', v_res.status;
  end if;
  update public.tickets set status = 'issued', issued_by = auth.uid(), issued_at = now()
  where reservation_id = v_res.id and status = 'reserved';
  update public.reservations set status = 'issued' where id = v_res.id;
end;
$$;

-- Second scan at the gangway: mark the issued tickets boarded.
create function public.board_reservation(p_reservation_id uuid) returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_res public.reservations;
  v_trip public.trips;
  v_count integer;
begin
  if not private.is_staff() then raise exception 'Staff only' using errcode = '42501'; end if;
  select * into v_res from public.reservations where id = p_reservation_id for update;
  if not found then raise exception 'Reservation not found'; end if;
  select * into v_trip from public.trips where id = v_res.trip_id;
  if v_trip.status in ('departed', 'arrived', 'cancelled') then
    raise exception 'The trip is %', v_trip.status;
  end if;
  update public.tickets set status = 'boarded', boarded_by = auth.uid(), boarded_at = now()
  where reservation_id = v_res.id and status = 'issued';
  get diagnostics v_count = row_count;
  if v_count = 0 then raise exception 'No issued tickets to board on this reservation'; end if;
  return v_count;
end;
$$;

-- Walk-in at the booth: typed by staff, paid on the spot, so the tickets are issued at once.
-- p_passengers: [{"full_name", "address", "age", "contact_number", "class_id", "discount_type_id"}]
-- Staff check the physical ID for discounts; the age rule (senior from 60) is still enforced here.
create function public.create_walk_in(p_trip_id uuid, p_passengers jsonb, p_services jsonb default '[]')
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
begin
  if not private.is_staff() then raise exception 'Staff only' using errcode = '42501'; end if;
  select * into v_trip from public.trips where id = p_trip_id for update;
  if not found then raise exception 'No such trip'; end if;
  if v_trip.status not in ('scheduled', 'boarding') then raise exception 'The trip is %', v_trip.status; end if;
  perform private.check_reservation_input(v_trip, p_passengers, p_services);
  select * into v_regular from public.discount_types where code = 'regular';

  insert into public.reservations (trip_id, source, status, created_by)
  values (p_trip_id, 'walk_in', 'issued', v_uid)
  returning id into v_res_id;

  for v_p in select * from jsonb_array_elements(p_passengers) loop
    if coalesce(trim(v_p ->> 'full_name'), '') = '' then raise exception 'Enter each passenger''s name'; end if;
    v_age := (v_p ->> 'age')::integer;
    if v_age is null or v_age not between 0 and 130 then raise exception 'Enter each passenger''s age'; end if;
    select f.price_centavos into v_base from public.fares f
    where f.route_id = v_trip.route_id and f.class_id = (v_p ->> 'class_id')::uuid;
    if v_base is null then raise exception 'No fare for that class on this route'; end if;
    select * into v_disc from public.discount_types where id = coalesce((v_p ->> 'discount_type_id')::uuid, v_regular.id);
    if not found then raise exception 'Unknown discount'; end if;
    if v_disc.min_age is not null and v_age < v_disc.min_age then
      raise exception '% must be at least % for the % fare', v_p ->> 'full_name', v_disc.min_age, v_disc.name;
    end if;
    v_fare := private.apply_discount(v_base, v_disc.percent);
    begin
      insert into public.tickets (trip_id, reservation_id, full_name, address, age, contact_number, class_id,
                                  discount_type_id, fare_centavos, status, entered_by, issued_by, issued_at)
      values (p_trip_id, v_res_id, trim(v_p ->> 'full_name'), coalesce(trim(v_p ->> 'address'), ''), v_age,
              nullif(trim(v_p ->> 'contact_number'), ''), (v_p ->> 'class_id')::uuid, v_disc.id, v_fare,
              'issued', v_uid, v_uid, now());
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

revoke all on function public.booth_scan(text) from public, anon;
revoke all on function public.issue_reservation(uuid) from public, anon;
revoke all on function public.board_reservation(uuid) from public, anon;
revoke all on function public.create_walk_in(uuid, jsonb, jsonb) from public, anon;
grant execute on function public.booth_scan(text) to authenticated;
grant execute on function public.issue_reservation(uuid) to authenticated;
grant execute on function public.board_reservation(uuid) to authenticated;
grant execute on function public.create_walk_in(uuid, jsonb, jsonb) to authenticated;
