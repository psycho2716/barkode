-- Each vehicle has one passenger assigned as its driver, so staff know who rides it. Vehicles are one per
-- line. The driver takes the vehicle's free place; any other free places go to the next passengers listed.

alter table public.service_rates add column needs_driver boolean not null default false;
update public.service_rates set needs_driver = true where needs_plate_number or name = 'Bicycle';

-- No foreign key on purpose: it would add a second path between tickets and reservation services, and a
-- ticket is cancelled, never deleted, while its reservation exists.
alter table public.reservation_services add column driver_ticket_id uuid;

-- Which passengers (0-based, in the order listed) ride free.
create function private.free_passengers_of(p_services jsonb, p_passengers integer) returns integer[]
language sql
stable
set search_path = ''
as $$
  with drivers as (
    select distinct (s ->> 'driver')::integer as i
    from jsonb_array_elements(coalesce(p_services, '[]')) s
    join public.service_rates r on r.id = (s ->> 'service_rate_id')::uuid
    where s ->> 'driver' is not null and r.free_passengers > 0
  ),
  others as (
    select n as i from generate_series(0, p_passengers - 1) n
    where n not in (select i from drivers)
    order by n
    limit greatest(private.free_passenger_slots(p_services) - (select count(*) from drivers), 0)
  )
  select coalesce(array_agg(i), '{}') from (select i from drivers union all select i from others) x;
$$;
revoke all on function private.free_passengers_of(jsonb, integer) from public, anon, authenticated;

drop function private.add_reservation_services(uuid, jsonb);
-- Insert service lines (name and price copied), with each vehicle's driver ticket, and return their total.
create function private.add_reservation_services(p_reservation_id uuid, p_services jsonb, p_ticket_ids uuid[] default '{}')
returns integer
language plpgsql
set search_path = ''
as $$
declare
  v_total integer := 0;
  v_svc jsonb;
  v_rate public.service_rates;
  v_qty integer;
begin
  for v_svc in select * from jsonb_array_elements(coalesce(p_services, '[]')) loop
    select * into v_rate from public.service_rates where id = (v_svc ->> 'service_rate_id')::uuid;
    v_qty := coalesce((v_svc ->> 'quantity')::integer, 1);
    insert into public.reservation_services (reservation_id, service_rate_id, name, quantity, plate_number, price_centavos, driver_ticket_id)
    values (p_reservation_id, v_rate.id, v_rate.name, v_qty, nullif(upper(trim(v_svc ->> 'plate_number')), ''),
            v_rate.price_centavos, p_ticket_ids[(v_svc ->> 'driver')::integer + 1]);
    v_total := v_total + v_rate.price_centavos * v_qty;
  end loop;
  return v_total;
end;
$$;
revoke all on function private.add_reservation_services(uuid, jsonb, uuid[]) from public, anon, authenticated;

create or replace function private.check_reservation_input(p_trip public.trips, p_passengers jsonb, p_services jsonb)
returns void
language plpgsql
stable
set search_path = ''
as $$
declare
  v_svc jsonb;
  v_rate public.service_rates;
begin
  if jsonb_typeof(p_passengers) <> 'array' or jsonb_array_length(p_passengers) not between 1 and 10 then
    raise exception 'A reservation has 1 to 10 passengers';
  end if;
  if jsonb_typeof(coalesce(p_services, '[]')) <> 'array' or jsonb_array_length(coalesce(p_services, '[]')) > 10 then
    raise exception 'At most 10 service lines';
  end if;
  for v_svc in select * from jsonb_array_elements(coalesce(p_services, '[]')) loop
    select * into v_rate from public.service_rates where id = (v_svc ->> 'service_rate_id')::uuid;
    if not found or not v_rate.active or v_rate.route_id <> p_trip.route_id then
      raise exception 'That service is not offered on this route';
    end if;
    if coalesce((v_svc ->> 'quantity')::integer, 1) not between 1 and 20 then
      raise exception 'Service quantity must be 1 to 20';
    end if;
    if v_rate.needs_driver and coalesce((v_svc ->> 'quantity')::integer, 1) <> 1 then
      raise exception 'Add each % on its own line, with its own driver', v_rate.name;
    end if;
    if v_svc ->> 'driver' is not null and (not v_rate.needs_driver
       or (v_svc ->> 'driver')::integer not between 0 and jsonb_array_length(p_passengers) - 1) then
      raise exception 'The driver must be one of the passengers';
    end if;
    if v_rate.needs_plate_number and coalesce(trim(v_svc ->> 'plate_number'), '') = '' then
      raise exception '% needs a plate number', v_rate.name;
    end if;
  end loop;
  if exists (select 1 from jsonb_array_elements(coalesce(p_services, '[]')) s
             where s ->> 'driver' is not null group by s ->> 'driver' having count(*) > 1) then
    raise exception 'Each vehicle needs its own driver';
  end if;
end;
$$;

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
  v_free integer[];
  v_n integer := 0;
  v_included boolean;
begin
  if v_uid is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into v_trip from public.trips where id = p_trip_id;
  if not found then raise exception 'No such trip'; end if;
  perform private.check_reservation_input(v_trip, p_passengers, p_services);
  v_free := private.free_passengers_of(p_services, jsonb_array_length(p_passengers));
  for v_p in select * from jsonb_array_elements(p_passengers) loop
    if not exists (select 1 from public.travelers where id = (v_p ->> 'traveler_id')::uuid and account_id = v_uid) then
      raise exception 'Traveler not found';
    end if;
    select * into v_q from private.quote_ticket(p_trip_id, (v_p ->> 'class_id')::uuid, (v_p ->> 'traveler_id')::uuid);
    v_n := v_n + 1;
    v_included := (v_n - 1) = any (v_free);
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
  v_free integer[];
  v_ids uuid[] := '{}';
  v_id uuid;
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

  v_free := private.free_passengers_of(p_services, jsonb_array_length(p_passengers));

  for v_p in select * from jsonb_array_elements(p_passengers) loop
    select * into v_traveler from public.travelers
    where id = (v_p ->> 'traveler_id')::uuid and account_id = v_uid;
    if not found then raise exception 'Traveler not found'; end if;
    if v_traveler.id = any (v_seen) then raise exception 'A traveler can only be added once'; end if;
    v_seen := v_seen || v_traveler.id;
    select * into v_q from private.quote_ticket(p_trip_id, (v_p ->> 'class_id')::uuid, v_traveler.id);
    v_n := v_n + 1;
    v_included := (v_n - 1) = any (v_free);
    if v_included then v_q.fare := private.fare_with_vehicle(p_trip_id, v_q.discount_type_id, v_q.fare); end if;
    begin
      insert into public.tickets (trip_id, reservation_id, traveler_id, full_name, address, age, contact_number,
                                  class_id, discount_type_id, fare_centavos, entered_by, free_with_vehicle)
      values (p_trip_id, v_res_id, v_traveler.id, v_traveler.full_name, v_traveler.address, v_q.age,
              v_traveler.contact_number, (v_p ->> 'class_id')::uuid, v_q.discount_type_id, v_q.fare, v_uid, v_included)
      returning id into v_id;
      v_ids := v_ids || v_id;
    exception when check_violation then
      raise exception 'Not enough seats left in that class' using errcode = 'P0001';
    end;
    v_total := v_total + v_q.fare;
  end loop;

  v_total := v_total + private.add_reservation_services(v_res_id, p_services, v_ids);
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
  v_free integer[];
  v_ids uuid[] := '{}';
  v_id uuid;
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

  v_free := private.free_passengers_of(p_services, jsonb_array_length(p_passengers));
  if exists (select 1 from jsonb_array_elements(coalesce(p_services, '[]')) s
             join public.service_rates r on r.id = (s ->> 'service_rate_id')::uuid
             where r.needs_driver and s ->> 'driver' is null) then
    raise exception 'Choose who drives each vehicle';
  end if;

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
    v_included := (v_n - 1) = any (v_free);
    if v_included then v_fare := private.fare_with_vehicle(p_trip_id, v_disc.id, v_fare); end if;
    begin
      insert into public.tickets (trip_id, reservation_id, full_name, address, age, contact_number, class_id,
                                  discount_type_id, fare_centavos, status, entered_by, issued_by, issued_at, free_with_vehicle)
      values (p_trip_id, v_res_id, trim(v_p ->> 'full_name'), coalesce(trim(v_p ->> 'address'), ''), v_age,
              nullif(trim(v_p ->> 'contact_number'), ''), (v_p ->> 'class_id')::uuid, v_disc.id, v_fare,
              'issued', v_uid, v_uid, now(), v_included)
      returning id into v_id;
      v_ids := v_ids || v_id;
    exception when check_violation then
      raise exception 'Not enough seats left in that class' using errcode = 'P0001';
    end;
    v_total := v_total + v_fare;
  end loop;

  v_total := v_total + private.add_reservation_services(v_res_id, p_services, v_ids);
  update public.reservations set total_centavos = v_total where id = v_res_id;
  return v_res_id;
end;
$$;

create or replace function public.issue_reservation(p_reservation_id uuid) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_res public.reservations;
begin
  if not private.is_staff() then raise exception 'Staff only' using errcode = '42501'; end if;
  select * into v_res from public.reservations where id = p_reservation_id for update;
  if not found or v_res.company_id is distinct from private.my_company() then
    raise exception 'Reservation not found';
  end if;
  if v_res.status <> 'reserved' or v_res.expires_at <= now() then
    raise exception 'This reservation can''t be issued (it is %)', v_res.status;
  end if;
  if exists (select 1 from public.reservation_services s join public.service_rates r on r.id = s.service_rate_id
             where s.reservation_id = v_res.id and r.needs_driver
               and not exists (select 1 from public.tickets t where t.id = s.driver_ticket_id and t.status <> 'cancelled')) then
    raise exception 'Choose who drives each vehicle first (Edit details)';
  end if;
  update public.tickets set status = 'issued', issued_by = auth.uid(), issued_at = now()
  where reservation_id = v_res.id and status = 'reserved';
  update public.reservations set status = 'issued' where id = v_res.id;
end;
$$;

create or replace function public.staff_update_reservation(p_reservation_id uuid, p_passengers jsonb, p_services jsonb default '[]')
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
  v_ids uuid[] := '{}';
  v_id uuid;
  v_line_id uuid;
  v_drivers jsonb := '[]';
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
    if v_rate.needs_driver then
      if v_qty <> 1 then raise exception 'Add each % on its own line, with its own driver', v_rate.name; end if;
      if v_svc ->> 'driver' is null
         or (v_svc ->> 'driver')::integer not between 0 and jsonb_array_length(p_passengers) - 1 then
        raise exception 'Choose who drives each vehicle';
      end if;
    end if;
    v_line_id := v_line.id;
    if v_line.id is null then
      insert into public.reservation_services (reservation_id, service_rate_id, name, quantity, plate_number, price_centavos)
      values (v_res.id, v_rate.id, v_rate.name, v_qty, v_plate, v_rate.price_centavos) returning id into v_line_id;
    elsif v_line.service_rate_id <> v_rate.id then
      update public.reservation_services
      set service_rate_id = v_rate.id, name = v_rate.name, price_centavos = v_rate.price_centavos,
          quantity = v_qty, plate_number = v_plate
      where id = v_line.id;
    else
      update public.reservation_services set quantity = v_qty, plate_number = v_plate where id = v_line.id;
    end if;
    v_drivers := v_drivers || jsonb_build_object('line', v_line_id, 'driver', case when v_rate.needs_driver then (v_svc ->> 'driver')::integer end);
  end loop;
  if exists (select 1 from jsonb_array_elements(v_drivers) d where d ->> 'driver' is not null group by d ->> 'driver' having count(*) > 1) then
    raise exception 'Each vehicle needs its own driver';
  end if;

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
                nullif(trim(v_p ->> 'contact_number'), ''), v_class, v_disc.id, v_fare, auth.uid(), v_free, now(), auth.uid())
        returning id into v_id;
      else
        v_id := v_t.id;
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
    v_ids := v_ids || v_id;
  end loop;

  update public.reservation_services s set driver_ticket_id = v_ids[(d ->> 'driver')::integer + 1]
  from jsonb_array_elements(v_drivers) d where s.id = (d ->> 'line')::uuid;

  perform private.recompute_reservation_total(v_res.id);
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
      select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'service_rate_id', s.service_rate_id, 'driver_ticket_id', s.driver_ticket_id, 'name', s.name, 'quantity', s.quantity,
        'plate_number', s.plate_number, 'price', s.price_centavos) order by s.created_at), '[]')
      from public.reservation_services s where s.reservation_id = v_res.id)
  );
end;
$$;
