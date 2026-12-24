-- End-to-end database flows, run as the real API roles (anon, authenticated passenger, staff, admin).
-- Run with psql against a LOCAL database only (it inserts auth users, inside a transaction that is rolled back):
--   psql postgresql://postgres:postgres@127.0.0.1:54322/postgres -v ON_ERROR_STOP=1 -f supabase/tests/flows.test.sql
\set QUIET on
begin;

create function pg_temp.ok(p_cond boolean, p_what text) returns void language plpgsql as $$
begin
  if p_cond is distinct from true then raise exception 'FAILED: %', p_what; end if;
end $$;

create function pg_temp.fails(p_sql text, p_what text) returns void language plpgsql as $$
begin
  begin
    execute p_sql;
  exception when others then
    return;
  end;
  raise exception 'FAILED (expected an error): %', p_what;
end $$;

-- Act as a signed-in user (or anon with null).
create function pg_temp.act_as(p_uid uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  if p_uid is null then
    perform set_config('request.jwt.claims', '{"role":"anon"}', true);
    perform set_config('role', 'anon', true);
  else
    perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
    perform set_config('role', 'authenticated', true);
  end if;
end $$;
create function pg_temp.as_postgres() returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
end $$;

-- ------------------------------------------------------------ pure rules (same cases as the Vitest suite)
select pg_temp.ok(private.apply_discount(50000, 20) = 40000, 'discount 20% of 500');
select pg_temp.ok(private.apply_discount(33333, 20) = 26666, 'discount rounds down below half');
select pg_temp.ok(private.apply_discount(12345, 12.5) = 10802, 'discount rounds half up');
select pg_temp.ok(private.apply_discount(10000, 100) = 0, 'discount 100%');
select pg_temp.ok(private.age_on('1966-05-10', '2026-05-09T16:30:00Z') = 60, 'age uses the Manila date');
select pg_temp.ok(private.age_on('1966-05-10', '2026-05-09T12:00:00Z') = 59, 'age before birthday');
select pg_temp.ok(private.age_on('2008-02-29', '2026-02-28T12:00:00+08') = 17, 'leap day before');
select pg_temp.ok(private.age_on('2008-02-29', '2026-03-01T12:00:00+08') = 18, 'leap day after');
select pg_temp.ok(private.names_match('Juan P. Dela Cruz', 'DELA CRUZ, JUAN PEREZ'), 'name: order and initial');
select pg_temp.ok(private.names_match('Jose Rizal Jr.', 'RIZAL, JOSE'), 'name: suffix');
select pg_temp.ok(private.names_match('Maria Peña', 'MARIA PENA'), 'name: accents');
select pg_temp.ok(not private.names_match('Juan Dela Cruz', 'PEDRO DELA CRUZ'), 'name: different person');
select pg_temp.ok(not private.names_match('Juan', 'JUAN DELA CRUZ'), 'name: too many extra words');
select pg_temp.ok(not private.names_match('', 'JUAN'), 'name: empty');
select pg_temp.ok(not private.names_match('Maria Clara', 'SANTOS, MARIA CLARA'), 'name: missing surname');
select pg_temp.ok(not private.names_match('Juan X. Dela Cruz', 'DELA CRUZ, JUAN PEREZ'), 'name: wrong initial');

-- ------------------------------------------------------------ accounts
insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, created_at, updated_at)
values
  ('a0000000-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'barkode-test-passenger@example.com', '{"full_name":"Juan Dela Cruz","role":"admin"}', now(), now()),
  ('a0000000-0000-4000-8000-000000000002', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'barkode-test-other@example.com', '{"full_name":"Other Person"}', now(), now()),
  ('a0000000-0000-4000-8000-000000000003', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'barkode-test-staff@example.com', '{"full_name":"Booth Staff"}', now(), now()),
  ('a0000000-0000-4000-8000-000000000004', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'barkode-test-admin@example.com', '{"full_name":"Admin"}', now(), now());

select pg_temp.ok((select role from public.profiles where id = 'a0000000-0000-4000-8000-000000000001') = 'passenger',
  'sign-up makes a passenger, ignoring a role in metadata');
-- Staff and admin of the sample company.
update public.profiles set role = 'staff', company_id = '5a3b1e00-0000-4000-8000-000000000001' where id = 'a0000000-0000-4000-8000-000000000003';
update public.profiles set role = 'admin', company_id = '5a3b1e00-0000-4000-8000-000000000001' where id = 'a0000000-0000-4000-8000-000000000004';

-- Pick a trip a few days out and its classes.
select t.id as trip_id, t.route_id from public.trips t join public.vessels v on v.id = t.vessel_id
where v.name = 'MV Sample Voyager' and t.departs_at > now() + interval '2 days' order by t.departs_at limit 1 \gset
select id as eco from public.accommodation_classes where name = 'Economy' \gset
select id as tour from public.accommodation_classes where name = 'Tourist' \gset
select id as senior from public.discount_types where code = 'senior' and company_id = '5a3b1e00-0000-4000-8000-000000000001' \gset
select id as regular from public.discount_types where code = 'regular' and company_id = '5a3b1e00-0000-4000-8000-000000000001' \gset
select price_centavos as eco_fare from public.fares where route_id = :'route_id' and class_id = :'eco' \gset
select id as moto from public.service_rates where route_id = :'route_id' and name = 'Motorcycle' \gset

-- ------------------------------------------------------------ passenger: RLS
select pg_temp.act_as('a0000000-0000-4000-8000-000000000001');
select pg_temp.fails($$update public.profiles set role = 'admin' where id = auth.uid()$$, 'passenger sets own role');
update public.fares set price_centavos = 1;
select pg_temp.ok((select min(price_centavos) from public.fares) > 1, 'passenger cannot change fares (RLS)');
select pg_temp.ok((select count(*) from public.fares) > 0, 'passenger reads fares');
update public.profiles set phone = '09171234567' where id = auth.uid();

insert into public.travelers (account_id, is_account_holder, full_name, address, birth_date, contact_number, discount_code)
values (auth.uid(), true, 'Juan P. Dela Cruz', 'Calapan City', '1960-01-15', '09171234567', 'senior')
returning id as juan \gset
insert into public.travelers (account_id, full_name, address, birth_date, discount_code)
values (auth.uid(), 'Maria Clara', 'Calapan City', '1995-06-01', 'regular')
returning id as maria \gset
select pg_temp.fails($$update public.travelers set id_status = 'verified'$$, 'passenger verifies own ID');

select pg_temp.act_as('a0000000-0000-4000-8000-000000000002');
select pg_temp.ok((select count(*) from public.travelers) = 0, 'other passenger sees no travelers');
select pg_temp.ok((select count(*) from public.profiles) = 1, 'other passenger sees only own profile');
select pg_temp.fails(format($$select public.create_reservation(%L, %L)$$, :'trip_id',
  json_build_array(json_build_object('traveler_id', :'juan', 'class_id', :'eco'))), 'book someone else''s traveler');

-- ------------------------------------------------------------ reservation
select pg_temp.act_as('a0000000-0000-4000-8000-000000000001');
select public.quote_reservation(:'trip_id',
  json_build_array(json_build_object('traveler_id', :'juan', 'class_id', :'eco'))::jsonb) as quote \gset
select pg_temp.ok((:'quote'::jsonb -> 'passengers' -> 0 ->> 'fare')::int = private.apply_discount(:eco_fare, 20),
  'discount applies without an ID photo');

select pg_temp.fails(format($$select public.create_reservation(%L, %L, %L)$$, :'trip_id',
  json_build_array(json_build_object('traveler_id', :'juan', 'class_id', :'eco')),
  json_build_array(json_build_object('service_rate_id', :'moto', 'quantity', 1))), 'motorcycle without plate');

select public.create_reservation(:'trip_id',
  -- Maria is listed first, so she takes the motorcycle's free place and Juan still pays.
  json_build_array(json_build_object('traveler_id', :'maria', 'class_id', :'tour'),
                   json_build_object('traveler_id', :'juan', 'class_id', :'eco'))::jsonb,
  json_build_array(json_build_object('service_rate_id', :'moto', 'quantity', 1, 'plate_number', 'abc 1234', 'driver', 0))::jsonb
) as res_id \gset
select pg_temp.ok((select count(*) from public.tickets where reservation_id = :'res_id') = 2, 'two tickets');
select pg_temp.ok((select total_centavos from public.reservations where id = :'res_id') =
  (select sum(fare_centavos) from public.tickets where reservation_id = :'res_id') + 120000, 'total = fares + motorcycle');
select pg_temp.ok((select plate_number from public.reservation_services where reservation_id = :'res_id') = 'ABC 1234',
  'plate upper-cased');
select pg_temp.ok((select taken from public.trip_seat_counts where trip_id = :'trip_id' and class_id = :'eco') = 1,
  'seat taken');

select public.reservation_qr(:'res_id') as qr \gset
select pg_temp.ok(:'qr' ~ '^BK1\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]{43}$', 'QR token format');
select pg_temp.ok(length(:'qr') < 2953, 'QR fits');

-- Editing a name sends the traveler back to pending; upcoming ticket follows.
update public.travelers set address = 'Batangas City' where id = :'maria';
select pg_temp.ok((select address from public.tickets where traveler_id = :'maria') = 'Batangas City',
  'address change flows to the unpaid ticket');

-- ------------------------------------------------------------ ID check
select pg_temp.as_postgres();
insert into storage.objects (bucket_id, name, owner_id)
values ('id-photos', 'a0000000-0000-4000-8000-000000000001/juan/1.jpg', 'a0000000-0000-4000-8000-000000000001'),
       ('id-photos', 'a0000000-0000-4000-8000-000000000001/maria/1.jpg', 'a0000000-0000-4000-8000-000000000001');
select pg_temp.act_as('a0000000-0000-4000-8000-000000000001');

select public.submit_id_reading(:'juan', 'philsys', 'a0000000-0000-4000-8000-000000000001/juan/1.jpg',
  null, null) ->> 'result' as r1 \gset
-- A reading that doesn't match changes nothing and suspends nobody.
select public.submit_id_reading(:'maria', 'drivers_license', 'a0000000-0000-4000-8000-000000000001/maria/1.jpg',
  'PEDRO SANTOS', '1960-01-15') ->> 'result' as r2 \gset
select pg_temp.ok(:'r1' = 'needs_review' and :'r2' = 'needs_review', 'photo saved for staff');
select pg_temp.ok((select full_name from public.travelers where id = :'maria') = 'Maria Clara'
  and (select mismatch_count = 0 and not suspended from public.profiles where id = auth.uid()), 'nothing enforced');

-- ------------------------------------------------------------ booth
select public.reservation_qr(:'res_id') as qr \gset
select pg_temp.act_as('a0000000-0000-4000-8000-000000000001');
select pg_temp.fails(format('select public.booth_scan(%L)', :'qr'), 'passenger uses the booth');

select pg_temp.act_as('a0000000-0000-4000-8000-000000000003');
select pg_temp.ok((select count(*) from public.travelers) >= 2, 'staff read travelers');
select public.booth_scan(:'qr' || E'\r\n') as scan \gset
select pg_temp.ok((:'scan'::jsonb ->> 'action') = 'issue', 'valid code: issue');
select pg_temp.ok(jsonb_array_length(:'scan'::jsonb -> 'tickets') = 2, 'scan shows the passengers');
select pg_temp.ok(jsonb_array_length(:'scan'::jsonb -> 'payload' -> 'p') = 2, 'payload has the passengers');
select pg_temp.ok((public.booth_scan(regexp_replace(:'qr', '.$', 'A')) ->> 'reason') = 'bad_signature'
  or (public.booth_scan(regexp_replace(:'qr', '.$', 'B')) ->> 'reason') = 'bad_signature', 'edited code refused');
select pg_temp.ok((public.booth_scan('hello') ->> 'reason') = 'malformed', 'garbage refused');

select id as juan_ticket from public.tickets where reservation_id = :'res_id' and traveler_id = :'juan' \gset
select total_centavos as before_total from public.reservations where id = :'res_id' \gset
select public.set_ticket_discount_rejected(:'juan_ticket', true);
select pg_temp.ok((select fare_centavos from public.tickets where id = :'juan_ticket') = :eco_fare, 'refused: regular fare');
select pg_temp.ok((select total_centavos from public.reservations where id = :'res_id') =
  :before_total + :eco_fare - private.apply_discount(:eco_fare, 20), 'refused: total follows');
select pg_temp.act_as('a0000000-0000-4000-8000-000000000001');
select pg_temp.fails(format('select public.set_ticket_discount_rejected(%L, false)', :'juan_ticket'), 'passenger restores own discount');
update public.travelers set address = 'Calapan' where id = :'juan';
select pg_temp.ok((select fare_centavos from public.tickets where id = :'juan_ticket') = :eco_fare,
  'refusal survives a traveler edit');
select pg_temp.act_as('a0000000-0000-4000-8000-000000000003');
select public.set_ticket_discount_rejected(:'juan_ticket', false);
select pg_temp.ok((select total_centavos from public.reservations where id = :'res_id') = :before_total, 'undo restores the discount');

select public.issue_reservation(:'res_id');
select pg_temp.fails(format('select public.set_ticket_discount_rejected(%L, true)', :'juan_ticket'), 'no change after payment');
select pg_temp.ok((select count(*) from public.tickets where reservation_id = :'res_id' and status = 'issued') = 2, 'issued');
select pg_temp.ok((select issued_by from public.tickets where reservation_id = :'res_id' limit 1)
  = 'a0000000-0000-4000-8000-000000000003', 'audit: issued_by');
select pg_temp.ok((public.booth_scan(:'qr') ->> 'action') = 'board', 'second scan: board');
select public.board_reservation(:'res_id');
select pg_temp.ok((public.booth_scan(:'qr') ->> 'action') is null, 'third scan refused (used)');

-- Walk-ins.
select public.create_walk_in(:'trip_id', json_build_array(
  json_build_object('full_name', 'Walk In', 'address', 'Batangas', 'age', 65, 'class_id', :'eco', 'discount_type_id', :'senior'))::jsonb
) as walk_id \gset
select pg_temp.ok((select status from public.tickets where reservation_id = :'walk_id') = 'issued', 'walk-in issued');
select pg_temp.ok((select fare_centavos from public.tickets where reservation_id = :'walk_id') =
  private.apply_discount(:eco_fare, 20), 'walk-in senior fare');
select pg_temp.fails(format('select public.create_walk_in(%L, %L)', :'trip_id', json_build_array(
  json_build_object('full_name', 'Too Young', 'age', 59, 'class_id', :'eco', 'discount_type_id', :'senior'))),
  'walk-in senior under 60');
select pg_temp.fails(format('select public.admin_set_role(%L, %L)', 'a0000000-0000-4000-8000-000000000002', 'admin'),
  'staff makes an admin');

-- ------------------------------------------------------------ suspension, cancel, expiry
select pg_temp.act_as('a0000000-0000-4000-8000-000000000001');
select public.create_reservation(:'trip_id',
  json_build_array(json_build_object('traveler_id', :'juan', 'class_id', :'eco'))::jsonb) as res2 \gset
select public.cancel_reservation(:'res2');
select pg_temp.ok((select status from public.tickets where reservation_id = :'res2') = 'cancelled', 'cancel frees tickets');
select pg_temp.fails(format('select public.reservation_qr(%L)', :'res2'), 'no QR for a cancelled reservation');

-- An admin can still suspend and reinstate by hand.
select pg_temp.act_as('a0000000-0000-4000-8000-000000000004');
select public.admin_set_suspended('a0000000-0000-4000-8000-000000000001', true);
select pg_temp.act_as('a0000000-0000-4000-8000-000000000001');
select pg_temp.fails(format($$select public.create_reservation(%L, %L)$$, :'trip_id',
  json_build_array(json_build_object('traveler_id', :'juan', 'class_id', :'eco'))), 'suspended account reserves');

select pg_temp.act_as('a0000000-0000-4000-8000-000000000004');
select public.admin_set_suspended('a0000000-0000-4000-8000-000000000001', false);
select pg_temp.ok((select not suspended and mismatch_count = 0 from public.profiles
  where id = 'a0000000-0000-4000-8000-000000000001'), 'admin reinstates');
select pg_temp.ok((select count(*) from public.account_directory()) = 3, 'admin lists company members and passengers who booked with it');
select pg_temp.ok(not exists (select 1 from public.account_directory() where id = 'a0000000-0000-4000-8000-000000000002'),
  'passengers who never booked with the company are not listed');
select pg_temp.fails(format('select public.admin_set_role(%L, %L)', 'a0000000-0000-4000-8000-000000000004', 'staff'),
  'the last admin can''t demote themselves');
update public.fares set price_centavos = price_centavos where route_id = :'route_id';

select pg_temp.act_as('a0000000-0000-4000-8000-000000000001');
select public.create_reservation(:'trip_id',
  json_build_array(json_build_object('traveler_id', :'juan', 'class_id', :'eco'))::jsonb) as res3 \gset
select pg_temp.as_postgres();
update public.reservations set expires_at = now() - interval '1 minute' where id = :'res3';
select private.run_maintenance();
select pg_temp.ok((select status from public.reservations where id = :'res3') = 'expired', 'unpaid reservation expires');
select pg_temp.ok((select status from public.tickets where reservation_id = :'res3') = 'cancelled', 'expired tickets free seats');

-- ------------------------------------------------------------ multi-company
-- A ferry company registers itself: sign-up metadata with "company" makes a company and its admin.
select pg_temp.as_postgres();
insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, created_at, updated_at)
values ('a0000000-0000-4000-8000-000000000005', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
  'barkode-test-otherco@example.com', '{"full_name":"Other Owner","company":{"name":"Other Ferries Inc.","contact_phone":"09170000000"}}', now(), now());
select company_id as otherco from public.profiles where id = 'a0000000-0000-4000-8000-000000000005' \gset
select pg_temp.ok((select role from public.profiles where id = 'a0000000-0000-4000-8000-000000000005') = 'admin'
  and :'otherco' is not null, 'company sign-up makes the user that company''s admin');
select pg_temp.ok((select count(*) from public.discount_types where company_id = :'otherco') = 4
  and (select count(*) from public.accommodation_classes where company_id = :'otherco') = 3, 'new company gets default fare types and classes');
select pg_temp.ok(not public.company_name_available('other ferries inc.'), 'company names are unique, ignoring case');

-- The other company sees none of the sample company's passengers and can't use its tickets.
select pg_temp.act_as('a0000000-0000-4000-8000-000000000005');
select pg_temp.ok((select count(*) from public.tickets) = 0, 'other company sees no foreign tickets');
select pg_temp.ok((select count(*) from public.travelers) = 0, 'other company sees no foreign travelers');
select pg_temp.ok((select count(*) from public.analytics_trips) = 0, 'other company analytics are empty');
select pg_temp.ok((public.booth_scan(:'qr') ->> 'reason') = 'other_company', 'foreign ticket refused at the booth');
select pg_temp.fails(format('select public.issue_reservation(%L)', :'res_id'), 'issue a foreign reservation');
select pg_temp.fails(format('select public.admin_set_role(%L, %L)', 'a0000000-0000-4000-8000-000000000003', 'admin'), 'promote another company''s staff');
update public.fares set price_centavos = 1;
update public.routes set duration_min = 1;
select pg_temp.as_postgres();
select pg_temp.ok((select min(price_centavos) from public.fares) > 1 and (select min(duration_min) from public.routes) > 1,
  'another company can''t change the sample company''s fares or routes');
select pg_temp.act_as('a0000000-0000-4000-8000-000000000005');
insert into public.vessels (name) values ('MV Other Star') returning company_id as vessel_co \gset
select pg_temp.ok(:'vessel_co' = :'otherco', 'new vessel defaults to the admin''s company');
select pg_temp.fails(format($$insert into public.vessel_seats (vessel_id, class_id, seats) select id, %L, 10 from public.vessels where name = 'MV Other Star'$$, :'eco'),
  'seats in another company''s class');

-- ------------------------------------------------------------ anon
select pg_temp.act_as(null);
select pg_temp.ok((select count(*) from public.counter_board) > 0, 'anon reads the counter board');
select pg_temp.ok((select count(*) from public.tickets) = 0, 'anon sees no tickets');
select pg_temp.ok((select count(*) from public.profiles) = 0, 'anon sees no profiles');
select pg_temp.fails('select public.create_reservation(gen_random_uuid(), ''[]'')', 'anon reserves');

select pg_temp.as_postgres();
select 'flows tests passed' as result;
-- ------------------------------------------------------------ free places with a vehicle
select pg_temp.act_as('a0000000-0000-4000-8000-000000000001');
select id as car from public.service_rates s where s.route_id = (select route_id from public.trips where id = :'trip_id') and s.name = 'Car' \gset
select public.quote_reservation(:'trip_id',
  json_build_array(json_build_object('traveler_id', :'juan', 'class_id', :'tour'))::jsonb,
  json_build_array(json_build_object('service_rate_id', :'moto', 'quantity', 1, 'plate_number', 'A1'))::jsonb) as vq \gset
select pg_temp.ok((:'vq'::jsonb -> 'passengers' -> 0 ->> 'free_with_vehicle')::boolean, 'motorcycle driver rides free');
select pg_temp.ok((:'vq'::jsonb -> 'passengers' -> 0 ->> 'fare')::int
  < (:'vq'::jsonb -> 'passengers' -> 0 ->> 'base_fare')::int, 'an upgrade costs only the difference');
select public.create_reservation(:'trip_id',
  json_build_array(json_build_object('traveler_id', :'juan', 'class_id', :'eco'),
                   json_build_object('traveler_id', :'maria', 'class_id', :'eco'))::jsonb,
  json_build_array(json_build_object('service_rate_id', :'moto', 'quantity', 1, 'plate_number', 'A1'))::jsonb) as vres \gset
select pg_temp.ok((select count(*) from public.tickets where reservation_id = :'vres' and free_with_vehicle and fare_centavos = 0) = 1,
  'one free place per motorcycle');
select pg_temp.ok((select total_centavos from public.reservations where id = :'vres') =
  (select sum(fare_centavos) from public.tickets where reservation_id = :'vres') + 120000, 'total counts the free fare');
update public.travelers set address = 'Moved, Batangas' where id = :'juan';
select pg_temp.ok((select fare_centavos from public.tickets where reservation_id = :'vres' and free_with_vehicle) = 0,
  'still free after the traveler changes');
select id as free_ticket from public.tickets where reservation_id = :'vres' and free_with_vehicle \gset
select pg_temp.act_as('a0000000-0000-4000-8000-000000000003');
select public.set_ticket_discount_rejected(:'free_ticket', true);
select pg_temp.ok((select fare_centavos from public.tickets where id = :'free_ticket') = 0, 'refused driver still rides free');

select pg_temp.act_as('a0000000-0000-4000-8000-000000000003');
select public.create_walk_in(:'trip_id', json_build_array(
    json_build_object('full_name', 'Driver One', 'age', 30, 'class_id', :'eco'),
    json_build_object('full_name', 'Rider Two', 'age', 30, 'class_id', :'eco'),
    json_build_object('full_name', 'Rider Three', 'age', 30, 'class_id', :'eco'))::jsonb,
  json_build_array(json_build_object('service_rate_id', :'car', 'quantity', 1, 'plate_number', 'B2', 'driver', 0))::jsonb) as vwalk \gset
select pg_temp.ok((select count(*) from public.tickets where reservation_id = :'vwalk' and fare_centavos = 0) = 2,
  'a car carries the driver and one more');
select pg_temp.ok((select total_centavos from public.reservations where id = :'vwalk') = :eco_fare + 350000, 'third passenger pays');

-- ------------------------------------------------------------ staff correct a scanned reservation
select pg_temp.as_postgres();
update public.profiles set suspended = false where id = 'a0000000-0000-4000-8000-000000000001';
select pg_temp.act_as('a0000000-0000-4000-8000-000000000001');
select public.create_reservation(:'trip_id',
  json_build_array(json_build_object('traveler_id', :'maria', 'class_id', :'eco'),
                   json_build_object('traveler_id', :'juan', 'class_id', :'eco'))::jsonb,
  json_build_array(json_build_object('service_rate_id', :'moto', 'quantity', 1, 'plate_number', 'M1'))::jsonb) as er \gset
select public.reservation_qr(:'er') as eqr \gset
select pg_temp.fails(format('select public.staff_update_reservation(%L, %L)', :'er', '[]'), 'passenger edits at the booth');
select pg_temp.act_as('a0000000-0000-4000-8000-000000000003');

-- The reservation as the booth form would send it back.
create function pg_temp.pax(p_res uuid) returns jsonb language sql as $$
  select jsonb_agg(jsonb_build_object('ticket_id', id, 'full_name', full_name, 'age', age, 'address', address,
    'contact_number', contact_number, 'class_id', class_id, 'discount_type_id', discount_type_id,
    'free_with_vehicle', free_with_vehicle) order by free_with_vehicle desc, full_name)
  from public.tickets where reservation_id = p_res and status <> 'cancelled' $$;
create function pg_temp.svc(p_res uuid) returns jsonb language sql as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'service_rate_id', service_rate_id, 'quantity', quantity,
    'plate_number', plate_number, 'driver', 0)), '[]') from public.reservation_services where reservation_id = p_res $$;

-- Motorcycle becomes a car: both ride free.
select public.staff_update_reservation(:'er',
  (select jsonb_agg(p || '{"free_with_vehicle": true}') from jsonb_array_elements(pg_temp.pax(:'er')) p),
  jsonb_build_array(pg_temp.svc(:'er') -> 0 || jsonb_build_object('service_rate_id', :'car', 'plate_number', 'c2', 'driver', 0)));
select pg_temp.ok((select total_centavos from public.reservations where id = :'er') = 350000, 'car: two ride free');
select pg_temp.ok((select plate_number from public.reservation_services where reservation_id = :'er') = 'C2', 'new plate');
select pg_temp.act_as('a0000000-0000-4000-8000-000000000003');
select public.staff_update_reservation(:'er', pg_temp.pax(:'er') || jsonb_build_array(pg_temp.pax(:'er') -> 0
  || '{"ticket_id": null, "full_name": "Added At Booth", "free_with_vehicle": false}'), pg_temp.svc(:'er'));
select pg_temp.act_as('a0000000-0000-4000-8000-000000000001');
select pg_temp.ok(exists (select 1 from public.tickets where reservation_id = :'er' and full_name = 'Added At Booth' and traveler_id is null),
  'passenger reads a ticket staff added');
select pg_temp.act_as('a0000000-0000-4000-8000-000000000003');
-- A motorcycle carries only one.
select pg_temp.fails(format('select public.staff_update_reservation(%L, %L, %L)', :'er', pg_temp.pax(:'er'),
  jsonb_build_array(pg_temp.svc(:'er') -> 0 || jsonb_build_object('service_rate_id', :'moto'))), 'too many free places');
-- A name correction keeps the price and survives the passenger editing the traveler.
select public.staff_update_reservation(:'er',
  (select jsonb_agg(case when p ->> 'full_name' = 'Maria Clara' then p || '{"full_name": "Maria C. Santos"}' else p end)
   from jsonb_array_elements(pg_temp.pax(:'er')) p), pg_temp.svc(:'er'));
select pg_temp.act_as('a0000000-0000-4000-8000-000000000001');
update public.travelers set address = 'Naujan' where id = :'maria';
select pg_temp.ok(exists (select 1 from public.tickets where reservation_id = :'er' and full_name = 'Maria C. Santos'
  and address <> 'Naujan'), 'staff correction survives a traveler edit');
select pg_temp.act_as('a0000000-0000-4000-8000-000000000003');
-- Vehicle removed, one passenger removed: the seat is freed.
select taken as taken_before from public.trip_seat_counts where trip_id = :'trip_id' and class_id = :'eco' \gset
select public.staff_update_reservation(:'er',
  jsonb_build_array(pg_temp.pax(:'er') -> 0 || '{"free_with_vehicle": false}'), '[]');
select pg_temp.ok((select taken from public.trip_seat_counts where trip_id = :'trip_id' and class_id = :'eco')
  = :taken_before - 2, 'removed passengers free their seats');
select pg_temp.ok((select total_centavos from public.reservations where id = :'er') =
  (select fare_centavos from public.tickets where reservation_id = :'er' and status = 'reserved'), 'total follows');
select pg_temp.ok((public.booth_scan(:'eqr') ->> 'action') = 'issue', 'the old QR still works');
-- A full class refuses another passenger.
select pg_temp.as_postgres();
update public.trip_seat_counts set capacity = taken where trip_id = :'trip_id' and class_id = :'eco';
select pg_temp.act_as('a0000000-0000-4000-8000-000000000003');
select pg_temp.fails(format('select public.staff_update_reservation(%L, %L)', :'er',
  pg_temp.pax(:'er') || jsonb_build_array(pg_temp.pax(:'er') -> 0 || '{"ticket_id": null}')), 'full class');
-- After payment only price-neutral corrections.
select public.issue_reservation(:'er');
select public.staff_update_reservation(:'er', jsonb_build_array(pg_temp.pax(:'er') -> 0 || '{"full_name": "Paid Fix"}'));
select pg_temp.ok((select count(*) from public.tickets where reservation_id = :'er' and full_name = 'Paid Fix') = 1, 'paid name fix');
select pg_temp.fails(format('select public.staff_update_reservation(%L, %L)', :'er',
  jsonb_build_array(pg_temp.pax(:'er') -> 0 || jsonb_build_object('class_id', :'tour'))), 'paid price change');

-- ------------------------------------------------------------ vehicle drivers
select pg_temp.as_postgres();
update public.trip_seat_counts set capacity = taken + 20 where trip_id = :'trip_id';
select pg_temp.act_as('a0000000-0000-4000-8000-000000000001');
select public.create_reservation(:'trip_id',
  json_build_array(json_build_object('traveler_id', :'maria', 'class_id', :'eco'),
                   json_build_object('traveler_id', :'juan', 'class_id', :'eco'))::jsonb,
  json_build_array(json_build_object('service_rate_id', :'moto', 'quantity', 1, 'plate_number', 'D1', 'driver', 1))::jsonb) as dr \gset
select pg_temp.ok((select t.traveler_id = :'juan' and t.free_with_vehicle from public.reservation_services s
  join public.tickets t on t.id = s.driver_ticket_id where s.reservation_id = :'dr'), 'the chosen driver rides free');
select pg_temp.fails(format($$select public.create_reservation(%L, %L, %L)$$, :'trip_id',
  json_build_array(json_build_object('traveler_id', :'juan', 'class_id', :'eco')),
  json_build_array(json_build_object('service_rate_id', :'moto', 'plate_number', 'A', 'driver', 0),
                   json_build_object('service_rate_id', :'car', 'plate_number', 'B', 'driver', 0))), 'one driver, two vehicles');
select pg_temp.fails(format($$select public.create_reservation(%L, %L, %L)$$, :'trip_id',
  json_build_array(json_build_object('traveler_id', :'juan', 'class_id', :'eco')),
  json_build_array(json_build_object('service_rate_id', :'moto', 'plate_number', 'A', 'quantity', 2))), 'two vehicles on one line');
-- An older app sends no driver: booked, but staff must choose one before issuing.
select public.create_reservation(:'trip_id',
  json_build_array(json_build_object('traveler_id', :'juan', 'class_id', :'eco'))::jsonb,
  json_build_array(json_build_object('service_rate_id', :'moto', 'quantity', 1, 'plate_number', 'E1'))::jsonb) as nd \gset
select pg_temp.act_as('a0000000-0000-4000-8000-000000000003');
select pg_temp.fails(format('select public.issue_reservation(%L)', :'nd'), 'issue without a driver');
select public.staff_update_reservation(:'nd', pg_temp.pax(:'nd'), pg_temp.svc(:'nd'));
select public.issue_reservation(:'nd');
select pg_temp.fails(format('select public.create_walk_in(%L, %L, %L)', :'trip_id',
  json_build_array(json_build_object('full_name', 'No Driver', 'age', 30, 'class_id', :'eco')),
  json_build_array(json_build_object('service_rate_id', :'moto', 'plate_number', 'F1'))), 'walk-in without a driver');

-- ------------------------------------------------------------ branches
select pg_temp.act_as(null);
select pg_temp.ok((select count(*) from public.company_branches) = 4 and (select count(*) from public.branch_routes) = 4, 'public reads branches');
select pg_temp.fails($$delete from public.branch_routes$$, 'anon unlinks');
select pg_temp.as_postgres();
insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, created_at, updated_at)
values ('a0000000-0000-4000-8000-000000000009', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
  'barkode-test-branch@example.com', '{"full_name":"B Admin","company":{"name":"Branch Test Lines","province_code":"1705200000",
  "province":"Oriental Mindoro","municipality_code":"1705205000","municipality":"Calapan City","zip_code":"5200"}}', now(), now()),
  ('a0000000-0000-4000-8000-000000000010', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
  'barkode-test-nobranch@example.com', '{"full_name":"N Admin","company":{"name":"No Branch Lines"}}', now(), now());
select pg_temp.ok((select count(*) from public.company_branches b join public.companies c on c.id = b.company_id
  where c.name = 'Branch Test Lines' and b.name = 'Main office') = 1, 'registration makes the first branch');
select pg_temp.ok((select count(*) from public.companies where name = 'No Branch Lines') = 1, 'registration works without a location');
select id as other_branch from public.company_branches where name = 'Main office' \gset
select id as our_branch from public.company_branches where name = 'Calapan branch' \gset
select pg_temp.act_as('a0000000-0000-4000-8000-000000000009');
update public.company_branches set zip_code = '9999' where id = :'our_branch';
select pg_temp.ok((select zip_code from public.company_branches where id = :'our_branch') = '5200', 'another company cannot edit');
select pg_temp.fails(format('insert into public.branch_routes values (%L, %L)', :'other_branch', :'route_id'), 'link another company''s route');
select pg_temp.fails(format('insert into public.branch_routes values (%L, %L)', :'our_branch', :'route_id'), 'link to another company''s branch');


-- ------------------------------------------------------------ reserving while the trip boards
select pg_temp.as_postgres();
insert into public.trips (route_id, vessel_id, departs_at)
select t.route_id, t.vessel_id, now() + m.mins * interval '1 minute'
from public.trips t cross join (values (45), (29)) as m (mins) where t.id = :'trip_id';
select id as soon from public.trips where departs_at = now() + interval '45 minutes' \gset
select id as late from public.trips where departs_at = now() + interval '29 minutes' \gset
select private.run_maintenance();
select pg_temp.ok((select status from public.trips where id = :'soon') = 'boarding', 'boarding opens an hour before');
select pg_temp.act_as('a0000000-0000-4000-8000-000000000001');
select public.create_reservation(:'soon', json_build_array(json_build_object('traveler_id', :'juan', 'class_id', :'eco'))::jsonb) as boarding_res \gset
select pg_temp.ok((select status from public.reservations where id = :'boarding_res') = 'reserved', 'reserve a boarding trip 45 minutes out');
select pg_temp.fails(format('select public.create_reservation(%L, %L)', :'late',
  json_build_array(json_build_object('traveler_id', :'juan', 'class_id', :'eco'))), 'reserve 29 minutes before departure');

rollback;
