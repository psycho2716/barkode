-- Delayed, departed and arrived. Runs inside a transaction that is rolled back.
-- Run with: psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/sailing_status.test.sql
begin;

do $$
declare
  v_company uuid := '5a3b1e00-0000-4000-8000-000000000001';
  v_staff uuid := gen_random_uuid();
  v_other uuid := gen_random_uuid();
  v_pax uuid := gen_random_uuid();
  v_route uuid;
  v_vessel uuid;
  v_eco uuid;
  v_regular uuid;
  v_trip uuid;
  v_late uuid;
  v_paid uuid;
  v_unpaid uuid;
  v_boarded uuid;
  v_missed uuid;
  v_pending uuid;
  v_new timestamptz;
  v_s uuid;
  v_eta int;
begin
  select id into v_vessel from public.vessels where name = 'MV Sample Pearl' and company_id = v_company;
  select r.id, r.duration_min into v_route, v_eta from public.routes r join public.ports p on p.id = r.origin_port_id
    where p.name = 'Matnog Port' and r.company_id = v_company;
  select id into v_eco from public.accommodation_classes where name = 'Economy' and company_id = v_company;
  select id into v_regular from public.discount_types where code = 'regular' and company_id = v_company;

  insert into auth.users (id, email) values (v_staff, 'barkode-test-sail-staff@example.com'),
    (v_other, 'barkode-test-sail-other@example.com'), (v_pax, 'barkode-test-sail-pax@example.com');
  update public.profiles set role = 'staff', company_id = v_company where id = v_staff;
  insert into public.companies (name, contact_email, address) values ('Other Sail Test', 'o@barkode.invalid', 'x');
  update public.profiles set role = 'staff', company_id = (select id from public.companies where name = 'Other Sail Test') where id = v_other;

  insert into public.trips (route_id, vessel_id, departs_at) values (v_route, v_vessel, now() + interval '45 minutes') returning id into v_trip;
  update public.trips set status = 'boarding' where id = v_trip;
  -- One paid and boarded, one paid and missing, one who never paid.
  insert into public.reservations (trip_id, source, status, total_centavos) values (v_trip, 'walk_in', 'issued', 0) returning id into v_paid;
  insert into public.tickets (trip_id, reservation_id, full_name, age, class_id, discount_type_id, fare_centavos, status)
    values (v_trip, v_paid, 'Boarded', 30, v_eco, v_regular, 100, 'boarded') returning id into v_boarded;
  insert into public.tickets (trip_id, reservation_id, full_name, age, class_id, discount_type_id, fare_centavos, status)
    values (v_trip, v_paid, 'Missed', 30, v_eco, v_regular, 100, 'issued') returning id into v_missed;
  insert into public.reservations (trip_id, source, status, total_centavos, expires_at)
    values (v_trip, 'walk_in', 'reserved', 0, now() + interval '15 minutes') returning id into v_unpaid;
  insert into public.tickets (trip_id, reservation_id, full_name, age, class_id, discount_type_id, fare_centavos)
    values (v_trip, v_unpaid, 'Unpaid', 30, v_eco, v_regular, 100) returning id into v_pending;

  -- Passengers and another company's staff are refused.
  perform set_config('request.jwt.claims', json_build_object('sub', v_pax, 'role', 'authenticated')::text, true);
  begin
    perform public.mark_departed(v_trip);
    raise exception 'passenger departed a trip';
  exception when insufficient_privilege then null;
  end;
  perform set_config('request.jwt.claims', json_build_object('sub', v_other, 'role', 'authenticated')::text, true);
  begin
    perform public.delay_trip(v_trip, now() + interval '3 hours');
    raise exception 'another company delayed our trip';
  exception when insufficient_privilege then null;
  end;

  perform set_config('request.jwt.claims', json_build_object('sub', v_staff, 'role', 'authenticated')::text, true);
  v_new := date_trunc('minute', now()) + interval '4 hours';
  perform public.delay_trip(v_trip, v_new);
  if not exists (select 1 from public.trips where id = v_trip and departs_at = v_new and original_departs_at is not null) then
    raise exception 'delay not recorded';
  end if;
  -- A boarded passenger keeps the trip in boarding.
  if (select status from public.trips where id = v_trip) <> 'boarding' then raise exception 'boarded trip reopened'; end if;
  if (select expires_at from public.reservations where id = v_unpaid) <> v_new - interval '30 minutes' then raise exception 'expiry did not move'; end if;
  begin
    perform public.delay_trip(v_trip, now() + interval '10 minutes');
    raise exception 'moved earlier than announced';
  exception when others then
    if sqlerrm = 'moved earlier than announced' then raise; end if;
  end;

  -- Nothing leaves at the scheduled time by itself.
  update public.trips set departs_at = now() - interval '1 hour' where id = v_trip;
  perform private.run_maintenance();
  if (select status from public.trips where id = v_trip) <> 'boarding' then raise exception 'clock departed it too soon'; end if;

  perform public.mark_departed(v_trip);
  if (select status from public.tickets where id = v_missed) <> 'no_show' then raise exception 'missing passenger not a no-show'; end if;
  if (select status from public.tickets where id = v_pending) <> 'cancelled'
     or (select status from public.reservations where id = v_unpaid) <> 'expired' then raise exception 'unpaid counted'; end if;
  if (select departed_at from public.trips where id = v_trip) is null then raise exception 'no departure time'; end if;

  perform public.undo_departed(v_trip);
  if (select status from public.tickets where id = v_missed) <> 'issued'
     or (select status from public.tickets where id = v_boarded) <> 'boarded'
     or (select status from public.tickets where id = v_pending) <> 'cancelled' then raise exception 'undo restored the wrong tickets'; end if;

  begin
    perform public.mark_arrived(v_trip);
    raise exception 'arrived before leaving';
  exception when others then
    if sqlerrm = 'arrived before leaving' then raise; end if;
  end;
  perform public.mark_departed(v_trip);
  perform public.mark_arrived(v_trip);
  if (select status from public.reservations where id = v_paid) <> 'completed' then raise exception 'not completed'; end if;

  -- The fallback: three hours after departure, then three after the expected arrival.
  insert into public.trips (route_id, vessel_id, departs_at) values (v_route, v_vessel, now() - interval '4 hours') returning id into v_late;
  perform private.run_maintenance();
  if (select status from public.trips where id = v_late) not in ('departed', 'arrived') then raise exception 'fallback did not depart'; end if;
  update public.trips set departs_at = now() - make_interval(mins => v_eta) - interval '370 minutes' where id = v_late;
  perform private.run_maintenance();
  if not exists (select 1 from public.trips where id = v_late and status = 'arrived' and departed_at is null and arrived_at is null) then
    raise exception 'fallback did not arrive';
  end if;

  -- Undoing what the clock did must stick.
  insert into public.trips (route_id, vessel_id, departs_at) values (v_route, v_vessel, now() - interval '5 hours') returning id into v_late;
  perform private.run_maintenance();
  perform public.undo_departed(v_late);
  perform private.run_maintenance();
  if (select status from public.trips where id = v_late) <> 'boarding' then raise exception 'the clock closed a reopened sailing'; end if;

  -- Past its time but never moved to boarding: staff can still say it left.
  insert into public.trips (route_id, vessel_id, departs_at) values (v_route, v_vessel, now() - interval '10 minutes') returning id into v_late;
  perform public.mark_departed(v_late);

  -- A timetable edit leaves a delayed sailing alone.
  update public.profiles set role = 'admin' where id = v_staff;
  perform public.save_trip_schedule(null, v_route, v_vessel, '03:10', array[1,2,3,4,5,6,7]::smallint[]);
  select id into v_s from public.trip_schedules where departs_time = '03:10';
  select id into v_late from public.trips where schedule_id = v_s order by departs_at offset 2 limit 1;
  perform public.delay_trip(v_late, (select departs_at + interval '2 hours' from public.trips where id = v_late));
  perform public.save_trip_schedule(v_s, v_route, v_vessel, '03:10', array[1,2,3,4,5,6,7]::smallint[]);
  if not exists (select 1 from public.trips where id = v_late and original_departs_at is not null) then
    raise exception 'timetable edit dropped the delayed sailing';
  end if;
end $$;

rollback;
