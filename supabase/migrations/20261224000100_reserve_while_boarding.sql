-- Maintenance marks a trip "boarding" 60 minutes before departure, but app reservations close 30 minutes
-- before it. create_reservation accepted only "scheduled", so the app listed trips it then refused.
-- The function is otherwise unchanged from 20261223000500_vehicle_drivers.sql.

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
  if v_trip.status not in ('scheduled', 'boarding') or v_trip.departs_at <= now() + interval '30 minutes' then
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
