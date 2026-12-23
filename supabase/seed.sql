-- barKode sample data: one sample company, "Sample Ferry Lines" (created by migration 700 with a fixed id),
-- with its routes, vessels, fares and trips. Real companies register on the dashboard and enter their own.
-- Safe to run more than once: reference rows upsert by name, and trips skip existing (vessel, departure) pairs.
-- Prices are integer centavos. Departure times are Asia/Manila wall-clock times.

insert into public.ports (name, city) values
  ('Batangas Port', 'Batangas City'),
  ('Calapan Port', 'Calapan City'),
  ('Matnog Port', 'Matnog, Sorsogon'),
  ('Allen Port', 'Allen, Northern Samar')
on conflict (name) do update set city = excluded.city;

insert into public.accommodation_classes (company_id, name, sort_order) values
  ('5a3b1e00-0000-4000-8000-000000000001', 'Economy', 1),
  ('5a3b1e00-0000-4000-8000-000000000001', 'Tourist', 2),
  ('5a3b1e00-0000-4000-8000-000000000001', 'Business', 3)
on conflict (company_id, name) do update set sort_order = excluded.sort_order;

insert into public.vessels (company_id, name) values
  ('5a3b1e00-0000-4000-8000-000000000001', 'MV Sample Voyager'),
  ('5a3b1e00-0000-4000-8000-000000000001', 'MV Sample Horizon'),
  ('5a3b1e00-0000-4000-8000-000000000001', 'MV Sample Pearl')
on conflict (company_id, name) do nothing;

insert into public.vessel_seats (vessel_id, class_id, seats)
select v.id, c.id, s.seats
from (values
  ('MV Sample Voyager', 'Economy', 300), ('MV Sample Voyager', 'Tourist', 120), ('MV Sample Voyager', 'Business', 40),
  ('MV Sample Horizon', 'Economy', 250), ('MV Sample Horizon', 'Tourist', 100), ('MV Sample Horizon', 'Business', 30),
  ('MV Sample Pearl', 'Economy', 200), ('MV Sample Pearl', 'Tourist', 80)
) as s (vessel, class, seats)
join public.vessels v on v.name = s.vessel and v.company_id = '5a3b1e00-0000-4000-8000-000000000001'
join public.accommodation_classes c on c.name = s.class and c.company_id = '5a3b1e00-0000-4000-8000-000000000001'
on conflict (vessel_id, class_id) do update set seats = excluded.seats;

insert into public.routes (company_id, origin_port_id, destination_port_id, duration_min)
select '5a3b1e00-0000-4000-8000-000000000001', o.id, d.id, r.duration_min
from (values
  ('Batangas Port', 'Calapan Port', 150),
  ('Calapan Port', 'Batangas Port', 150),
  ('Matnog Port', 'Allen Port', 90),
  ('Allen Port', 'Matnog Port', 90)
) as r (origin, destination, duration_min)
join public.ports o on o.name = r.origin
join public.ports d on d.name = r.destination
on conflict (company_id, origin_port_id, destination_port_id) do update set duration_min = excluded.duration_min;

-- Fares per route and class.
insert into public.fares (route_id, class_id, price_centavos)
select rt.id, c.id, f.price
from (values
  ('Batangas Port', 'Calapan Port', 'Economy', 38000), ('Batangas Port', 'Calapan Port', 'Tourist', 48000), ('Batangas Port', 'Calapan Port', 'Business', 65000),
  ('Calapan Port', 'Batangas Port', 'Economy', 38000), ('Calapan Port', 'Batangas Port', 'Tourist', 48000), ('Calapan Port', 'Batangas Port', 'Business', 65000),
  ('Matnog Port', 'Allen Port', 'Economy', 25000), ('Matnog Port', 'Allen Port', 'Tourist', 32000), ('Matnog Port', 'Allen Port', 'Business', 45000),
  ('Allen Port', 'Matnog Port', 'Economy', 25000), ('Allen Port', 'Matnog Port', 'Tourist', 32000), ('Allen Port', 'Matnog Port', 'Business', 45000)
) as f (origin, destination, class, price)
join public.ports o on o.name = f.origin
join public.ports d on d.name = f.destination
join public.routes rt on rt.origin_port_id = o.id and rt.destination_port_id = d.id
  and rt.company_id = '5a3b1e00-0000-4000-8000-000000000001'
join public.accommodation_classes c on c.name = f.class and c.company_id = '5a3b1e00-0000-4000-8000-000000000001'
on conflict (route_id, class_id) do update set price_centavos = excluded.price_centavos;

-- Discounts: 20% for students (RA 11314), seniors (RA 9994) and PWDs (RA 10754). Admins can change percents.
insert into public.discount_types (company_id, code, name, percent, requires_id, min_age, required_id_type, sort_order) values
  ('5a3b1e00-0000-4000-8000-000000000001', 'regular', 'Regular', 0, false, null, null, 1),
  ('5a3b1e00-0000-4000-8000-000000000001', 'student', 'Student', 20, true, null, 'school_id', 2),
  ('5a3b1e00-0000-4000-8000-000000000001', 'senior', 'Senior citizen', 20, true, 60, null, 3),
  ('5a3b1e00-0000-4000-8000-000000000001', 'pwd', 'Person with disability', 20, true, null, 'pwd_id', 4)
on conflict (company_id, code) do nothing;

-- A branch at each port, handling the sailings that leave from it.
insert into public.company_branches (company_id, name, province_code, province, municipality_code, municipality, zip_code, address)
values
  ('5a3b1e00-0000-4000-8000-000000000001', 'Batangas branch', '0401000000', 'Batangas', '0401005000', 'Batangas City', '4200', 'Batangas Port'),
  ('5a3b1e00-0000-4000-8000-000000000001', 'Calapan branch', '1705200000', 'Oriental Mindoro', '1705205000', 'Calapan City', '5200', 'Calapan Port'),
  ('5a3b1e00-0000-4000-8000-000000000001', 'Matnog branch', '0506200000', 'Sorsogon', '0506212000', 'Matnog', '4708', 'Matnog Port'),
  ('5a3b1e00-0000-4000-8000-000000000001', 'Allen branch', '0804800000', 'Northern Samar', '0804801000', 'Allen', '6405', 'Allen Port')
on conflict (company_id, name) do nothing;
insert into public.branch_routes (branch_id, route_id)
select b.id, r.id from public.company_branches b
join public.ports p on p.name = b.address
join public.routes r on r.company_id = b.company_id and r.origin_port_id = p.id
on conflict do nothing;

-- Vehicle and cargo rates per route.
insert into public.service_rates (route_id, name, price_centavos, needs_plate_number, free_passengers, needs_driver)
select rt.id, s.name, s.price, s.plate, s.free, true
from public.routes rt
cross join (values
  ('Bicycle', 15000, false, 0),
  ('Motorcycle', 120000, true, 1),
  ('Motorized Tricycle', 180000, true, 1),
  ('Car', 350000, true, 2),
  ('Truck', 800000, true, 2)
) as s (name, price, plate, free)
on conflict (route_id, name) do update set price_centavos = excluded.price_centavos, free_passengers = excluded.free_passengers, needs_driver = excluded.needs_driver;

-- Trips for the next 14 days. Voyager and Horizon alternate on Batangas–Calapan; Pearl sails Matnog–Allen.
insert into public.trips (route_id, vessel_id, departs_at)
select rt.id, v.id, (((now() at time zone 'Asia/Manila')::date + d) + s.at) at time zone 'Asia/Manila'
from generate_series(0, 13) as d
cross join (values
  ('Batangas Port', 'Calapan Port', 'MV Sample Voyager', time '06:00'),
  ('Calapan Port', 'Batangas Port', 'MV Sample Voyager', time '10:00'),
  ('Batangas Port', 'Calapan Port', 'MV Sample Voyager', time '14:00'),
  ('Calapan Port', 'Batangas Port', 'MV Sample Voyager', time '18:00'),
  ('Calapan Port', 'Batangas Port', 'MV Sample Horizon', time '06:00'),
  ('Batangas Port', 'Calapan Port', 'MV Sample Horizon', time '10:00'),
  ('Calapan Port', 'Batangas Port', 'MV Sample Horizon', time '14:00'),
  ('Batangas Port', 'Calapan Port', 'MV Sample Horizon', time '18:00'),
  ('Matnog Port', 'Allen Port', 'MV Sample Pearl', time '07:00'),
  ('Allen Port', 'Matnog Port', 'MV Sample Pearl', time '10:00'),
  ('Matnog Port', 'Allen Port', 'MV Sample Pearl', time '13:00'),
  ('Allen Port', 'Matnog Port', 'MV Sample Pearl', time '16:00')
) as s (origin, destination, vessel, at)
join public.ports o on o.name = s.origin
join public.ports dp on dp.name = s.destination
join public.routes rt on rt.origin_port_id = o.id and rt.destination_port_id = dp.id
  and rt.company_id = '5a3b1e00-0000-4000-8000-000000000001'
join public.vessels v on v.name = s.vessel and v.company_id = '5a3b1e00-0000-4000-8000-000000000001'
on conflict (vessel_id, departs_at) do nothing;
