-- Mock data for testing the UI in "Sample Ferry Lines". No secrets here.
-- Needs two existing accounts: a staff/admin of the company and a passenger. Fill in their emails:
--   sed 's/__ADMIN_EMAIL__/a@x.com/; s/__PAX_EMAIL__/p@x.com/' scripts/mock-sample-company.sql > /tmp/m.sql
--   scripts/sb-query.sh /tmp/m.sql
-- Runs once (stops if the passenger already has travelers). Mock walk-ins use contact number 09000000000.
-- Remove: see the cleanup block at the end of this file.
do $mock$
declare
  c_company constant uuid := '5a3b1e00-0000-4000-8000-000000000001';
  c_phone constant text := '09000000000';
  v_admin uuid := (select id from auth.users where email = '__ADMIN_EMAIL__');
  v_pax uuid := (select id from auth.users where email = '__PAX_EMAIL__');
  v_today date := (now() at time zone 'Asia/Manila')::date;
  first_names text[] := array['Maria','Jose','Ana','Juan','Liza','Ramon','Grace','Paolo','Jasmine','Carlo','Rhea','Miguel','Joy','Arnel','Cristina','Dennis','Nica','Rodel','Aileen','Victor'];
  last_names text[] := array['Santos','Reyes','Cruz','Bautista','Garcia','Mendoza','Torres','Villanueva','Ramos','Aquino','Dela Cruz','Navarro','Castillo','Flores','Gonzales'];
  towns text[] := array['Batangas City','Calapan City','Puerto Galera','Lipa City','Naujan','Matnog, Sorsogon','Allen, Northern Samar','Tanauan City'];
  t record; v_class record; v_disc public.discount_types; v_rate public.service_rates;
  v_res uuid; v_total int; v_fare int; v_age int; v_code text; v_n int; v_status public.ticket_status;
  v_pass jsonb; i int; j int; v_roll float;
  t_self uuid; t_spouse uuid; t_child uuid; t_lola uuid;
  v_econ uuid; v_tour uuid; v_trip uuid;
begin
  if v_admin is null or v_pax is null then raise exception 'Both accounts must exist first'; end if;
  if not exists (select 1 from public.profiles where id = v_admin and company_id = c_company and role = 'admin') then
    raise exception 'The first account is not an admin of the sample company';
  end if;
  if exists (select 1 from public.travelers where account_id = v_pax) then raise exception 'Mock data already loaded'; end if;
  perform setseed(0.42);

  update public.companies set contact_phone = coalesce(contact_phone, '043-000-0000'),
    address = coalesce(address, 'Pier 2, Batangas Port (mock address)') where id = c_company;

  -- ---------- 14 days of past trips, copying tomorrow's timetable
  insert into public.trips (route_id, vessel_id, departs_at, status)
  select s.route_id, s.vessel_id, s.departs_at - make_interval(days => d + 1), 'arrived'
  from public.trips s, generate_series(1, 14) d
  where s.company_id = c_company and (s.departs_at at time zone 'Asia/Manila')::date = v_today + 1
  on conflict (vessel_id, departs_at) do nothing;

  -- ---------- paid walk-ins on every past trip (history for analytics and manifests)
  for t in select * from public.trips where company_id = c_company and departs_at < now() order by departs_at loop
    for i in 1 .. 1 + floor(random() * 3)::int loop
      insert into public.reservations (trip_id, source, status, created_by, created_at)
      values (t.id, 'walk_in', 'completed', v_admin, t.departs_at - make_interval(mins => 40 + floor(random() * 600)::int))
      returning id into v_res;
      v_total := 0;
      for j in 1 .. 1 + floor(random() * 5)::int loop
        select sc.class_id, f.price_centavos as price into v_class
        from public.trip_seat_counts sc join public.fares f on f.class_id = sc.class_id and f.route_id = t.route_id
        where sc.trip_id = t.id order by random() * sc.capacity desc limit 1;
        v_roll := random();
        v_code := case when v_roll < 0.76 then 'regular' when v_roll < 0.88 then 'student' when v_roll < 0.96 then 'senior' else 'pwd' end;
        select * into v_disc from public.discount_types where company_id = c_company and code = v_code;
        v_age := case v_code when 'senior' then 60 + floor(random() * 20)::int when 'student' then 15 + floor(random() * 8)::int else 19 + floor(random() * 40)::int end;
        v_fare := private.apply_discount(v_class.price, v_disc.percent);
        v_status := case when random() < 0.05 then 'no_show' else 'boarded' end;
        insert into public.tickets (trip_id, reservation_id, full_name, address, age, contact_number, class_id, discount_type_id,
          fare_centavos, status, entered_by, issued_by, issued_at, boarded_by, boarded_at, created_at)
        values (t.id, v_res,
          first_names[1 + floor(random() * array_length(first_names, 1))::int] || ' ' || last_names[1 + floor(random() * array_length(last_names, 1))::int],
          towns[1 + floor(random() * array_length(towns, 1))::int], v_age, c_phone, v_class.class_id, v_disc.id, v_fare, v_status,
          v_admin, v_admin, t.departs_at - interval '35 minutes',
          case when v_status = 'boarded' then v_admin end, case when v_status = 'boarded' then t.departs_at - interval '15 minutes' end,
          t.departs_at - interval '35 minutes');
        v_total := v_total + v_fare;
      end loop;
      if random() < 0.15 then
        select * into v_rate from public.service_rates where route_id = t.route_id and needs_plate_number order by random() limit 1;
        insert into public.reservation_services (reservation_id, service_rate_id, name, quantity, plate_number, price_centavos)
        values (v_res, v_rate.id, v_rate.name, 1, 'MCK ' || (1000 + floor(random() * 8999)::int), v_rate.price_centavos);
        v_total := v_total + v_rate.price_centavos;
      end if;
      update public.reservations set total_centavos = v_total where id = v_res;
    end loop;
  end loop;

  -- ---------- the passenger's saved travelers
  update public.profiles set phone = coalesce(phone, '09170000001') where id = v_pax;
  insert into public.travelers (account_id, is_account_holder, full_name, address, birth_date, contact_number)
  values (v_pax, true, 'Akihiro Maisa', 'Calapan City', '1995-04-12', '09170000001') returning id into t_self;
  insert into public.travelers (account_id, full_name, address, birth_date, contact_number)
  values (v_pax, 'Hana Maisa', 'Calapan City', '1996-09-03', '09170000002') returning id into t_spouse;
  insert into public.travelers (account_id, full_name, address, birth_date, discount_code)
  values (v_pax, 'Ren Maisa', 'Calapan City', '2010-06-21', 'student') returning id into t_child;
  insert into public.travelers (account_id, full_name, address, birth_date, discount_code, id_status, verified_id_type)
  values (v_pax, 'Emiko Maisa', 'Calapan City', '1958-02-14', 'senior', 'verified', 'senior_citizen_id') returning id into t_lola;

  select id into v_econ from public.accommodation_classes where company_id = c_company and name = 'Economy';
  select id into v_tour from public.accommodation_classes where company_id = c_company and name = 'Tourist';

  -- ---------- the passenger's past trips (three completed, one cancelled)
  for i in 1 .. 4 loop
    select * into t from public.trips where company_id = c_company and (departs_at at time zone 'Asia/Manila')::date = v_today - i * 3
      order by departs_at limit 1;
    insert into public.reservations (account_id, trip_id, source, status, created_by, created_at)
    values (v_pax, t.id, 'app', case when i = 4 then 'cancelled' else 'completed' end::public.reservation_status, v_pax, t.departs_at - interval '2 days')
    returning id into v_res;
    select f.price_centavos into v_fare from public.fares f where f.route_id = t.route_id and f.class_id = v_econ;
    select * into v_disc from public.discount_types where company_id = c_company and code = 'regular';
    insert into public.tickets (trip_id, reservation_id, traveler_id, full_name, address, age, contact_number, class_id, discount_type_id,
      fare_centavos, status, entered_by, issued_by, issued_at, boarded_by, boarded_at, created_at)
    select t.id, v_res, tr.id, tr.full_name, tr.address, extract(year from age(t.departs_at::date, tr.birth_date))::int, tr.contact_number,
      v_econ, v_disc.id, v_fare, case when i = 4 then 'cancelled' else 'boarded' end::public.ticket_status, v_pax,
      case when i < 4 then v_admin end, case when i < 4 then t.departs_at - interval '40 minutes' end,
      case when i < 4 then v_admin end, case when i < 4 then t.departs_at - interval '15 minutes' end, t.departs_at - interval '2 days'
    from public.travelers tr where tr.id in (t_self, t_spouse);
    update public.reservations set total_centavos = v_fare * 2 where id = v_res;
  end loop;

  -- ---------- upcoming app reservations, through the real booking functions
  perform set_config('request.jwt.claims', json_build_object('sub', v_pax, 'role', 'authenticated')::text, true);
  select tr.id into v_trip from public.trips tr join public.routes r on r.id = tr.route_id join public.ports o on o.id = r.origin_port_id
    where tr.company_id = c_company and o.name = 'Batangas Port' and (tr.departs_at at time zone 'Asia/Manila')::date = v_today + 3
    order by tr.departs_at limit 1;
  select * into v_rate from public.service_rates s where s.name = 'Motorcycle' and s.route_id = (select route_id from public.trips where id = v_trip);
  perform public.create_reservation(v_trip,
    jsonb_build_array(jsonb_build_object('traveler_id', t_self, 'class_id', v_tour), jsonb_build_object('traveler_id', t_spouse, 'class_id', v_tour),
                      jsonb_build_object('traveler_id', t_child, 'class_id', v_tour)),
    jsonb_build_array(jsonb_build_object('service_rate_id', v_rate.id, 'quantity', 1, 'plate_number', 'MCK 2026')));

  select tr.id into v_trip from public.trips tr join public.routes r on r.id = tr.route_id join public.ports o on o.id = r.origin_port_id
    where tr.company_id = c_company and o.name = 'Calapan Port' and (tr.departs_at at time zone 'Asia/Manila')::date = v_today + 5
    order by tr.departs_at limit 1;
  v_res := public.create_reservation(v_trip,
    jsonb_build_array(jsonb_build_object('traveler_id', t_self, 'class_id', v_econ), jsonb_build_object('traveler_id', t_lola, 'class_id', v_econ)), '[]');
  perform set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
  perform public.issue_reservation(v_res);

  -- ---------- paid walk-ins on the next two days' trips
  for t in select * from public.trips where company_id = c_company and status in ('scheduled', 'boarding')
      and departs_at > now() + interval '5 minutes' and (departs_at at time zone 'Asia/Manila')::date <= v_today + 1 order by departs_at loop
    for i in 1 .. 1 + floor(random() * 3)::int loop
      v_pass := '[]';
      for j in 1 .. 1 + floor(random() * 4)::int loop
        select sc.class_id into v_class from public.trip_seat_counts sc where sc.trip_id = t.id order by random() * sc.capacity desc limit 1;
        v_pass := v_pass || jsonb_build_object(
          'full_name', first_names[1 + floor(random() * array_length(first_names, 1))::int] || ' ' || last_names[1 + floor(random() * array_length(last_names, 1))::int],
          'address', towns[1 + floor(random() * array_length(towns, 1))::int],
          'age', 19 + floor(random() * 40)::int, 'contact_number', c_phone, 'class_id', v_class.class_id);
      end loop;
      perform public.create_walk_in(t.id, v_pass, '[]');
    end loop;
  end loop;
  perform set_config('request.jwt.claims', '', true);
end
$mock$;

-- ---------------------------------------------------------------- cleanup (run by hand)
-- delete from public.reservations where account_id = (select id from auth.users where email = '__PAX_EMAIL__')
--   or id in (select reservation_id from public.tickets where contact_number = '09000000000');
-- delete from public.travelers where account_id = (select id from auth.users where email = '__PAX_EMAIL__');
-- delete from public.trips t where t.company_id = '5a3b1e00-0000-4000-8000-000000000001' and t.departs_at < '2026-12-20T00:00:00+08'
--   and not exists (select 1 from public.reservations r where r.trip_id = t.id);
-- Also: delete the mock ID photo under the passenger's folder in the id-photos bucket (Dashboard > Storage),
-- and clear the placeholder contact_phone and address on the company if you don't want them.
