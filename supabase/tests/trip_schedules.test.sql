-- Weekly timetables. Runs inside a transaction that is rolled back.
-- Run with: psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/trip_schedules.test.sql
begin;

do $$
declare
  v_company uuid := '5a3b1e00-0000-4000-8000-000000000001';
  v_admin uuid := gen_random_uuid();
  v_staff uuid := gen_random_uuid();
  v_other uuid := gen_random_uuid();
  v_route uuid;
  v_vessel uuid;
  v_eco uuid;
  v_regular uuid;
  v_s uuid;
  v_early uuid;
  v_trip uuid;
  v_cancelled uuid;
  v_trip_b uuid;
  v_res uuid;
  v_kept int;
  v_n int;
  v_today date := (now() at time zone 'Asia/Manila')::date;
begin
  select id into v_vessel from public.vessels where name = 'MV Sample Pearl' and company_id = v_company;
  select r.id into v_route from public.routes r join public.ports p on p.id = r.origin_port_id
    where p.name = 'Matnog Port' and r.company_id = v_company;
  select id into v_eco from public.accommodation_classes where name = 'Economy' and company_id = v_company;
  select id into v_regular from public.discount_types where code = 'regular' and company_id = v_company;

  insert into auth.users (id, email) values (v_admin, 'barkode-test-sched-admin@example.com'),
    (v_staff, 'barkode-test-sched-staff@example.com'), (v_other, 'barkode-test-sched-other@example.com');
  update public.profiles set role = 'admin', company_id = v_company where id = v_admin;
  update public.profiles set role = 'staff', company_id = v_company where id = v_staff;
  insert into public.companies (name, contact_email, address) values ('Other Lines Test', 'o@barkode.invalid', 'x');
  update public.profiles set role = 'admin', company_id = (select id from public.companies where name = 'Other Lines Test') where id = v_other;

  perform set_config('request.jwt.claims', json_build_object('sub', v_staff, 'role', 'authenticated')::text, true);
  begin
    perform public.save_trip_schedule(null, v_route, v_vessel, '12:00', array[1]::smallint[]);
    raise exception 'staff saved a schedule';
  exception when insufficient_privilege then null;
  end;
  perform set_config('request.jwt.claims', json_build_object('sub', v_other, 'role', 'authenticated')::text, true);
  begin
    perform public.save_trip_schedule(null, v_route, v_vessel, '12:00', array[1]::smallint[]);
    raise exception 'another company used our route';
  exception when others then
    if sqlerrm = 'another company used our route' then raise; end if;
  end;

  perform set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
  -- A trip already added by hand, ten days out: adopted, not doubled.
  insert into public.trips (route_id, vessel_id, departs_at)
    values (v_route, v_vessel, ((v_today + 10) + time '12:30') at time zone 'Asia/Manila');
  perform public.save_trip_schedule(null, v_route, v_vessel, '12:30', array[1,2,3,4,5,6,7]::smallint[]);
  select id into v_s from public.trip_schedules where departs_time = '12:30' and vessel_id = v_vessel;
  select count(*) into v_n from public.trips where schedule_id = v_s;
  if v_n not in (59, 60) then raise exception 'every day: expected 59 or 60 trips, got %', v_n; end if;
  select count(*) into v_n from public.trips where vessel_id = v_vessel and departs_at = ((v_today + 10) + time '12:30') at time zone 'Asia/Manila' and schedule_id = v_s;
  if v_n <> 1 then raise exception 'hand-made trip not adopted'; end if;
  select count(*) into v_n from public.trip_seat_counts c join public.trips t on t.id = c.trip_id where t.schedule_id = v_s and c.capacity > 0;
  if v_n = 0 then raise exception 'generated trips have no seats'; end if;

  -- Early morning in Manila is the previous day in UTC: the weekday must be Manila's.
  perform public.save_trip_schedule(null, v_route, v_vessel, '06:00', array[1]::smallint[]);
  select id into v_early from public.trip_schedules where departs_time = '06:00' and vessel_id = v_vessel;
  select count(*) into v_n from public.trips where schedule_id = v_early
    and (extract(isodow from departs_at at time zone 'Asia/Manila') <> 1 or (departs_at at time zone 'Asia/Manila')::time <> '06:00');
  if v_n <> 0 then raise exception 'wrong weekday or time in % trips', v_n; end if;
  select count(*) into v_n from public.trips where schedule_id = v_early;
  if v_n not in (8, 9) then raise exception 'Mondays only: expected 8 or 9, got %', v_n; end if;

  begin
    perform public.save_trip_schedule(null, v_route, v_vessel, '06:00', array[1,5]::smallint[]);
    raise exception 'clash allowed';
  exception when others then
    if sqlerrm = 'clash allowed' then raise; end if;
  end;

  -- A day the admin cancelled stays cancelled when the generator runs again.
  select id into v_cancelled from public.trips where schedule_id = v_s and schedule_date = v_today + 3;
  update public.trips set status = 'cancelled' where id = v_cancelled;
  select count(*) into v_n from public.trips;
  perform private.generate_scheduled_trips();
  if (select count(*) from public.trips) <> v_n then raise exception 'second run added trips'; end if;

  -- One booked day, then the time changes: that day keeps its sailing and gets no second one.
  select id into v_trip from public.trips where schedule_id = v_s and schedule_date = v_today + 5;
  insert into public.reservations (trip_id, source, total_centavos) values (v_trip, 'walk_in', 0) returning id into v_res;
  insert into public.tickets (trip_id, reservation_id, full_name, age, class_id, discount_type_id, fare_centavos)
    values (v_trip, v_res, 'Sched Test', 30, v_eco, v_regular, 25000);
  v_kept := public.save_trip_schedule(v_s, v_route, v_vessel, '13:45', array[1,2,3,4,5,6,7]::smallint[]);
  if v_kept <> 1 then raise exception 'expected 1 kept, got %', v_kept; end if;
  select count(*) into v_n from public.trips where schedule_id = v_s and schedule_date = v_today + 5;
  if v_n <> 1 or (select (departs_at at time zone 'Asia/Manila')::time from public.trips where id = v_trip) <> '12:30' then
    raise exception 'booked trip moved or doubled';
  end if;
  if (select (departs_at at time zone 'Asia/Manila')::time from public.trips where schedule_id = v_s and schedule_date = v_today + 6) <> '13:45' then
    raise exception 'unbooked trip kept the old time';
  end if;
  if (select status from public.trips where id = v_cancelled) <> 'cancelled' then raise exception 'cancelled day came back'; end if;
  if exists (select 1 from public.trips where schedule_id = v_s and schedule_date = v_today + 3 and status <> 'cancelled') then
    raise exception 'a new trip appeared on the cancelled day';
  end if;

  -- A day whose only booking was cancelled: moving the time away and back brings that day back.
  select id into v_trip_b from public.trips where schedule_id = v_s and schedule_date = v_today + 7;
  insert into public.reservations (trip_id, source, total_centavos, status) values (v_trip_b, 'walk_in', 0, 'cancelled');
  perform public.save_trip_schedule(v_s, v_route, v_vessel, '14:45', array[1,2,3,4,5,6,7]::smallint[]);
  if (select status from public.trips where id = v_trip_b) <> 'cancelled' then raise exception 'released trip not cancelled'; end if;
  perform public.save_trip_schedule(v_s, v_route, v_vessel, '13:45', array[1,2,3,4,5,6,7]::smallint[]);
  if not exists (select 1 from public.trips where id = v_trip_b and status = 'scheduled' and schedule_id = v_s) then
    raise exception 'changing back lost the day';
  end if;

  -- Removing takes the unbooked days with it; the booked one stays.
  v_kept := public.remove_trip_schedule(v_s);
  if v_kept <> 1 then raise exception 'remove: expected 1 kept, got %', v_kept; end if;
  if exists (select 1 from public.trips where id = v_trip_b and status <> 'cancelled') then raise exception 'removed day still sails'; end if;
  if not exists (select 1 from public.trips where id = v_trip and status = 'scheduled' and schedule_id is null) then
    raise exception 'booked trip lost';
  end if;
  select count(*) into v_n from public.trips where vessel_id = v_vessel and (departs_at at time zone 'Asia/Manila')::time = '13:45' and departs_at > now() and status <> 'cancelled';
  if v_n <> 0 then raise exception '% unbooked trips left behind', v_n; end if;
end $$;

rollback;
