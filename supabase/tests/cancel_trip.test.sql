-- Cancelling a sailing. Runs inside a transaction that is rolled back.
-- Run with: psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/cancel_trip.test.sql
begin;

do $$
declare
  co uuid := '5a3b1e00-0000-4000-8000-000000000001';
  v_admin uuid := gen_random_uuid(); v_staff uuid := gen_random_uuid(); v_other uuid := gen_random_uuid(); v_pax uuid := gen_random_uuid();
  route uuid; vessel uuid; eco uuid; regular uuid; v_trip uuid;
  paid uuid; unpaid uuid; boarded uuid; walkin uuid;
  fn text; who uuid; n bigint;
begin
  select id into vessel from public.vessels where name = 'MV Sample Pearl' and company_id = co;
  select r.id into route from public.routes r join public.ports p on p.id = r.origin_port_id where p.name = 'Matnog Port' and r.company_id = co;
  select id into eco from public.accommodation_classes where name = 'Economy' and company_id = co;
  select id into regular from public.discount_types where code = 'regular' and company_id = co;
  insert into auth.users (id, email) values (v_admin, 'barkode-test-cx-admin@example.com'), (v_staff, 'barkode-test-cx-staff@example.com'),
    (v_other, 'barkode-test-cx-other@example.com'), (v_pax, 'barkode-test-cx-pax@example.com');
  update public.profiles set role = 'admin', company_id = co where id = v_admin;
  update public.profiles set role = 'staff', company_id = co where id = v_staff;
  insert into public.companies (name, contact_email, address) values ('Other Cancel Test', 'o@barkode.invalid', 'x');
  update public.profiles set role = 'admin', company_id = (select id from public.companies where name = 'Other Cancel Test') where id = v_other;

  insert into public.trips (route_id, vessel_id, departs_at) values (route, vessel, now() + interval '45 minutes') returning id into v_trip;
  update public.trips set status = 'boarding' where id = v_trip;
  insert into public.reservations (trip_id, source, status, total_centavos) values (v_trip, 'walk_in', 'issued', 100) returning id into paid;
  insert into public.reservations (trip_id, source, status, total_centavos, expires_at) values (v_trip, 'walk_in', 'reserved', 100, now() + interval '10 minutes') returning id into unpaid;
  insert into public.reservations (trip_id, source, status, total_centavos) values (v_trip, 'walk_in', 'issued', 100) returning id into boarded;
  insert into public.reservations (trip_id, source, status, total_centavos) values (v_trip, 'walk_in', 'issued', 100) returning id into walkin;
  insert into public.tickets (trip_id, reservation_id, full_name, age, class_id, discount_type_id, fare_centavos, status)
  select v_trip, r.id, 'Cancel Test', 30, eco, regular, 100,
    (case when r.id = unpaid then 'reserved' when r.id = boarded then 'boarded' else 'issued' end)::public.ticket_status
  from public.reservations r where r.trip_id = v_trip;

  -- Booth staff, a passenger and another company's admin can't cancel.
  foreach who in array array[v_staff, v_pax, v_other] loop
    perform set_config('request.jwt.claims', json_build_object('sub', who, 'role', 'authenticated')::text, true);
    begin
      perform public.cancel_trip(v_trip);
      raise exception 'cancelled by the wrong person';
    exception when insufficient_privilege then null;
    end;
  end loop;

  perform set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
  perform public.cancel_trip(v_trip);
  if (select status from public.reservations where id = unpaid) <> 'cancelled' or exists (select 1 from public.tickets where reservation_id = unpaid and status <> 'cancelled') then
    raise exception 'unpaid booking not cancelled';
  end if;
  select count(*) into n from public.reservations where id in (paid, boarded, walkin) and status = 'issued' and refund_due_at is not null;
  if n <> 3 then raise exception 'expected 3 refunds due, got %', n; end if;

  begin
    perform public.issue_reservation(unpaid);
    raise exception 'payment taken';
  exception when others then
    if sqlerrm not like 'Don''t take payment%' then raise; end if;
  end;

  if (select fare_revenue from public.analytics_trips where trip_id = v_trip) <> 0 then raise exception 'revenue on a cancelled trip'; end if;
  if exists (select 1 from public.analytics_daily d where d.trip_date = (now() at time zone 'Asia/Manila')::date and d.source = 'walk_in' and d.revenue >= 100)
     and not exists (select 1 from public.reservations r join public.trips t on t.id = r.trip_id where t.status <> 'cancelled' and r.company_id = co and r.status in ('issued', 'completed') and (t.departs_at at time zone 'Asia/Manila')::date = (now() at time zone 'Asia/Manila')::date) then
    raise exception 'daily revenue counts the cancelled trip';
  end if;

  -- The booth records one refund, once.
  perform set_config('request.jwt.claims', json_build_object('sub', v_other, 'role', 'authenticated')::text, true);
  begin
    perform public.mark_refunded(paid);
    raise exception 'another company refunded';
  exception when others then
    if sqlerrm = 'another company refunded' then raise; end if;
  end;
  perform set_config('request.jwt.claims', json_build_object('sub', v_staff, 'role', 'authenticated')::text, true);
  perform public.mark_refunded(paid);
  if not exists (select 1 from public.reservations where id = paid and status = 'cancelled' and refunded_at is not null and refunded_by = v_staff) then
    raise exception 'refund not recorded';
  end if;
  begin
    perform public.mark_refunded(paid);
    raise exception 'refunded twice';
  exception when others then
    if sqlerrm = 'refunded twice' then raise; end if;
  end;

  perform set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
  perform public.restore_trip(v_trip);
  if (select status from public.trips where id = v_trip) <> 'boarding' then raise exception 'not restored'; end if;
  if (select status from public.reservations where id = paid) <> 'cancelled' then raise exception 'refunded booking came back'; end if;
  if (select status from public.reservations where id = unpaid) <> 'cancelled' then raise exception 'unpaid booking came back'; end if;
  if exists (select 1 from public.reservations where id in (boarded, walkin) and refund_due_at is not null) then raise exception 'refund still due'; end if;
  if (select fare_revenue from public.analytics_trips where trip_id = v_trip) <> 200 then raise exception 'revenue not back'; end if;
end $$;

rollback;
