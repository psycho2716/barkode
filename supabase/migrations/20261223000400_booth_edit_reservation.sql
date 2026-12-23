-- Booth staff can correct a scanned reservation (a different vehicle, another passenger, a misspelt name)
-- without making a new one. Prices can change only before payment.

alter table public.tickets
  add column edited_at timestamptz,
  add column edited_by uuid references auth.users (id) on delete set null;
create index tickets_edited_by_idx on public.tickets (edited_by);

-- p_passengers: [{"ticket_id"?, "full_name", "age", "address", "contact_number", "class_id",
--                 "discount_type_id", "free_with_vehicle"}]; tickets left out are cancelled.
-- p_services:   [{"id"?, "service_rate_id", "quantity", "plate_number"}]; lines left out are removed.
create function public.staff_update_reservation(p_reservation_id uuid, p_passengers jsonb, p_services jsonb default '[]')
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_res public.reservations;
  v_trip public.trips;
  v_t public.tickets;
  v_line public.reservation_services;
  v_rate public.service_rates;
  v_disc public.discount_types;
  v_p jsonb;
  v_svc jsonb;
  v_paid boolean;
  v_slots integer;
  v_base integer;
  v_fare integer;
  v_age integer;
  v_class uuid;
  v_discount uuid;
  v_free boolean;
  v_qty integer;
  v_plate text;
  v_keep_tickets uuid[];
  v_keep_lines uuid[];
  v_same_price boolean;
begin
  if not private.is_staff() then raise exception 'Staff only' using errcode = '42501'; end if;
  select * into v_res from public.reservations where id = p_reservation_id for update;
  if not found or v_res.company_id is distinct from private.my_company() then raise exception 'Reservation not found'; end if;
  select * into v_trip from public.trips where id = v_res.trip_id for update;
  v_paid := v_res.status = 'issued';
  if v_res.status not in ('reserved', 'issued') or (v_res.status = 'reserved' and v_res.expires_at <= now())
     or v_trip.status not in ('scheduled', 'boarding')
     or exists (select 1 from public.tickets where reservation_id = v_res.id and status in ('boarded', 'no_show')) then
    raise exception 'This reservation can no longer be changed';
  end if;
  if jsonb_typeof(p_passengers) <> 'array' or jsonb_array_length(p_passengers) not between 1 and 10 then
    raise exception 'A reservation has 1 to 10 passengers';
  end if;
  if jsonb_typeof(coalesce(p_services, '[]')) <> 'array' or jsonb_array_length(coalesce(p_services, '[]')) > 10 then
    raise exception 'At most 10 service lines';
  end if;

  -- ------------------------------------------------ vehicles and cargo
  select coalesce(array_agg((s ->> 'id')::uuid) filter (where s ->> 'id' is not null), '{}') into v_keep_lines
  from jsonb_array_elements(coalesce(p_services, '[]')) s;
  if v_paid and (jsonb_array_length(coalesce(p_services, '[]')) <> cardinality(v_keep_lines)
     or exists (select 1 from public.reservation_services where reservation_id = v_res.id and not id = any (v_keep_lines))) then
    raise exception 'Already paid: vehicles can''t be added or removed';
  end if;
  delete from public.reservation_services where reservation_id = v_res.id and not id = any (v_keep_lines);

  for v_svc in select * from jsonb_array_elements(coalesce(p_services, '[]')) loop
    v_qty := coalesce((v_svc ->> 'quantity')::integer, 1);
    if v_qty not between 1 and 20 then raise exception 'Service quantity must be 1 to 20'; end if;
    v_plate := nullif(upper(trim(v_svc ->> 'plate_number')), '');
    select * into v_rate from public.service_rates where id = (v_svc ->> 'service_rate_id')::uuid;
    if not found or v_rate.route_id <> v_trip.route_id then raise exception 'That service is not offered on this route'; end if;
    v_line := null;
    if v_svc ->> 'id' is not null then
      select * into v_line from public.reservation_services where id = (v_svc ->> 'id')::uuid and reservation_id = v_res.id;
      if not found then raise exception 'Service line not found'; end if;
    end if;
    if v_paid and (v_line.service_rate_id <> v_rate.id or v_line.quantity <> v_qty) then
      raise exception 'Already paid: only the plate number can be corrected';
    end if;
    -- An untouched line keeps its copied price, even if that service is no longer offered.
    if v_line.id is null or v_line.service_rate_id <> v_rate.id then
      if not v_rate.active then raise exception '% is no longer offered', v_rate.name; end if;
    end if;
    if v_rate.needs_plate_number and v_plate is null then raise exception '% needs a plate number', v_rate.name; end if;
    if v_line.id is null then
      insert into public.reservation_services (reservation_id, service_rate_id, name, quantity, plate_number, price_centavos)
      values (v_res.id, v_rate.id, v_rate.name, v_qty, v_plate, v_rate.price_centavos);
    elsif v_line.service_rate_id <> v_rate.id then
      update public.reservation_services
      set service_rate_id = v_rate.id, name = v_rate.name, price_centavos = v_rate.price_centavos,
          quantity = v_qty, plate_number = v_plate
      where id = v_line.id;
    else
      update public.reservation_services set quantity = v_qty, plate_number = v_plate where id = v_line.id;
    end if;
  end loop;

  -- ------------------------------------------------ passengers
  select coalesce(sum(r.free_passengers * s.quantity), 0) into v_slots
  from public.reservation_services s join public.service_rates r on r.id = s.service_rate_id
  where s.reservation_id = v_res.id;
  if not v_paid and (select count(*) from jsonb_array_elements(p_passengers) p
                     where (p ->> 'free_with_vehicle')::boolean) > v_slots then
    raise exception 'These vehicles carry % passenger(s) free', v_slots;
  end if;

  select coalesce(array_agg((p ->> 'ticket_id')::uuid) filter (where p ->> 'ticket_id' is not null), '{}') into v_keep_tickets
  from jsonb_array_elements(p_passengers) p;
  if cardinality(v_keep_tickets) <> (select count(*) from public.tickets
                                     where reservation_id = v_res.id and status <> 'cancelled' and id = any (v_keep_tickets)) then
    raise exception 'Ticket not found';
  end if;
  if v_paid and (cardinality(v_keep_tickets) <> jsonb_array_length(p_passengers)
     or exists (select 1 from public.tickets where reservation_id = v_res.id and status <> 'cancelled' and not id = any (v_keep_tickets))) then
    raise exception 'Already paid: passengers can''t be added or removed';
  end if;
  -- Free the seats of removed passengers before anyone else takes one.
  update public.tickets set status = 'cancelled', edited_at = now(), edited_by = auth.uid()
  where reservation_id = v_res.id and status <> 'cancelled' and not id = any (v_keep_tickets);

  for v_p in select * from jsonb_array_elements(p_passengers) loop
    if coalesce(trim(v_p ->> 'full_name'), '') = '' then raise exception 'Enter each passenger''s name'; end if;
    v_age := (v_p ->> 'age')::integer;
    if v_age is null or v_age not between 0 and 130 then raise exception 'Enter each passenger''s age'; end if;
    v_class := (v_p ->> 'class_id')::uuid;
    v_discount := (v_p ->> 'discount_type_id')::uuid;
    v_free := coalesce((v_p ->> 'free_with_vehicle')::boolean, false);
    v_t := null;
    if v_p ->> 'ticket_id' is not null then
      select * into v_t from public.tickets where id = (v_p ->> 'ticket_id')::uuid;
    end if;
    v_same_price := v_t.id is not null and v_t.class_id = v_class and v_t.discount_type_id = v_discount
                    and v_t.free_with_vehicle = v_free;
    if v_paid and not (v_same_price and v_t.age = v_age) then
      raise exception 'Already paid: only names, addresses, mobile numbers and plates can be corrected';
    end if;
    select * into v_disc from public.discount_types where id = v_discount and company_id = v_res.company_id;
    if not found then raise exception 'Unknown discount'; end if;
    if (not v_same_price or v_t.age <> v_age) and v_disc.min_age is not null and v_age < v_disc.min_age then
      raise exception '% must be at least % for the % fare', v_p ->> 'full_name', v_disc.min_age, v_disc.name;
    end if;
    if v_same_price then
      v_fare := v_t.fare_centavos;
    else
      select f.price_centavos into v_base from public.fares f where f.route_id = v_trip.route_id and f.class_id = v_class;
      if v_base is null then raise exception 'No fare for that class on this route'; end if;
      v_fare := private.apply_discount(v_base, v_disc.percent);
      if v_free then v_fare := private.fare_with_vehicle(v_trip.id, v_disc.id, v_fare); end if;
    end if;
    begin
      if v_t.id is null then
        insert into public.tickets (trip_id, reservation_id, full_name, address, age, contact_number, class_id,
                                    discount_type_id, fare_centavos, entered_by, free_with_vehicle, edited_at, edited_by)
        values (v_trip.id, v_res.id, trim(v_p ->> 'full_name'), coalesce(trim(v_p ->> 'address'), ''), v_age,
                nullif(trim(v_p ->> 'contact_number'), ''), v_class, v_disc.id, v_fare, auth.uid(), v_free, now(), auth.uid());
      else
        update public.tickets
        set full_name = trim(v_p ->> 'full_name'), address = coalesce(trim(v_p ->> 'address'), ''), age = v_age,
            contact_number = nullif(trim(v_p ->> 'contact_number'), ''), class_id = v_class,
            discount_type_id = v_disc.id, fare_centavos = v_fare, free_with_vehicle = v_free,
            rejected_discount_type_id = case when v_t.discount_type_id = v_disc.id then v_t.rejected_discount_type_id end,
            edited_at = now(), edited_by = auth.uid()
        where id = v_t.id;
      end if;
    exception when check_violation then
      raise exception 'Not enough seats left in that class' using errcode = 'P0001';
    end;
  end loop;

  perform private.recompute_reservation_total(v_res.id);
end;
$$;
revoke all on function public.staff_update_reservation(uuid, jsonb, jsonb) from public, anon;
grant execute on function public.staff_update_reservation(uuid, jsonb, jsonb) to authenticated;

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
    select tk.id, tk.trip_id, tk.class_id, tk.reservation_id, tk.free_with_vehicle, tk.rejected_discount_type_id, tr.full_name, tr.address, tr.contact_number
    from public.tickets tk
    join public.trips t on t.id = tk.trip_id
    join public.travelers tr on tr.id = tk.traveler_id
    where tk.traveler_id = p_traveler_id and tk.status = 'reserved' and t.departs_at > now()
      -- What staff corrected at the booth is not overwritten by the passenger's saved details.
      and tk.edited_at is null
  loop
    select * into v_q from private.quote_ticket(v_t.trip_id, v_t.class_id, p_traveler_id);
    -- Staff refused this ticket's discount at the booth: it stays at the regular fare.
    if v_t.rejected_discount_type_id is not null then
      v_q.fare := v_q.base_fare;
      select d.id into v_q.discount_type_id from public.discount_types d
      join public.trips t on t.company_id = d.company_id where t.id = v_t.trip_id and d.code = 'regular';
    end if;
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
        'discount_rejected', tk.rejected_discount_type_id is not null,
        'class_id', tk.class_id, 'discount_type_id', tk.discount_type_id, 'edited', tk.edited_at is not null,
        'rejected_discount', (select x.name from public.discount_types x where x.id = tk.rejected_discount_type_id),
        'id_photo_path', (select v.id_photo_path from public.id_verifications v
                          where v.traveler_id = tk.traveler_id order by v.created_at desc limit 1),
        'id_type', (select v.id_type from public.id_verifications v
                    where v.traveler_id = tk.traveler_id order by v.created_at desc limit 1)
      ) order by tk.created_at, tk.id), '[]')
      from public.tickets tk
      join public.accommodation_classes c on c.id = tk.class_id
      join public.discount_types d on d.id = tk.discount_type_id
      where tk.reservation_id = v_res.id and tk.status <> 'cancelled'),
    'services', (
      select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'service_rate_id', s.service_rate_id, 'name', s.name, 'quantity', s.quantity,
        'plate_number', s.plate_number, 'price', s.price_centavos) order by s.created_at), '[]')
      from public.reservation_services s where s.reservation_id = v_res.id)
  );
end;
$$;
