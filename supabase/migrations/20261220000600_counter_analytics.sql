-- Phase 6 and 7: the ESP32 counter view and analytics views.

-- ---------------------------------------------------------------- ESP32 counter
-- Upcoming departures per origin port with seats left and the Manila departure time, so the firmware
-- needs no clock: it asks for the first row for its port. Public (anon) read; no personal data.
create or replace view public.counter_board
with (security_invoker = true)
as
select
  t.id as trip_id,
  r.origin_port_id,
  t.departs_at,
  coalesce(sum(c.capacity - c.taken), 0)::integer as seats_left,
  to_char(t.departs_at at time zone 'Asia/Manila', 'HH24:MI') as departs_local
from public.trips t
join public.routes r on r.id = t.route_id
left join public.trip_seat_counts c on c.trip_id = t.id
where t.status in ('scheduled', 'boarding') and t.departs_at > now() - interval '10 minutes'
group by t.id, r.origin_port_id, t.departs_at;

-- ---------------------------------------------------------------- analytics (admins and staff, via RLS)
-- Per trip: passengers, load factor and revenue. Counts tickets that were sold (issued or boarded,
-- plus no-shows, who paid) and reservations still holding seats.
create view public.analytics_trips
with (security_invoker = true)
as
select
  t.id as trip_id,
  t.departs_at,
  (t.departs_at at time zone 'Asia/Manila')::date as trip_date,
  t.status as trip_status,
  t.route_id,
  op.name || ' → ' || dp.name as route_name,
  v.name as vessel_name,
  coalesce((select sum(c.capacity) from public.trip_seat_counts c where c.trip_id = t.id), 0)::integer as capacity,
  count(tk.id) filter (where tk.status in ('issued', 'boarded', 'no_show'))::integer as paid_passengers,
  count(tk.id) filter (where tk.status = 'reserved')::integer as reserved_passengers,
  count(tk.id) filter (where tk.status = 'boarded')::integer as boarded_passengers,
  coalesce(sum(tk.fare_centavos) filter (where tk.status in ('issued', 'boarded', 'no_show')), 0)::bigint as fare_revenue
from public.trips t
join public.routes r on r.id = t.route_id
join public.ports op on op.id = r.origin_port_id
join public.ports dp on dp.id = r.destination_port_id
join public.vessels v on v.id = t.vessel_id
left join public.tickets tk on tk.trip_id = t.id
group by t.id, op.name, dp.name, v.name;

-- Per day: revenue (fares + services) and passengers by source (app vs walk-in).
create view public.analytics_daily
with (security_invoker = true)
as
select
  (t.departs_at at time zone 'Asia/Manila')::date as trip_date,
  res.source,
  count(*)::integer as reservations,
  coalesce(sum(p.passengers), 0)::integer as passengers,
  coalesce(sum(res.total_centavos), 0)::bigint as revenue
from public.reservations res
join public.trips t on t.id = res.trip_id
cross join lateral (
  select count(*) as passengers from public.tickets tk
  where tk.reservation_id = res.id and tk.status in ('issued', 'boarded', 'no_show')
) p
where res.status in ('issued', 'completed')
group by 1, 2;

-- Discount mix of sold tickets.
create view public.analytics_discounts
with (security_invoker = true)
as
select
  (t.departs_at at time zone 'Asia/Manila')::date as trip_date,
  d.code as discount_code,
  d.name as discount_name,
  count(*)::integer as tickets,
  coalesce(sum(tk.fare_centavos), 0)::bigint as revenue
from public.tickets tk
join public.trips t on t.id = tk.trip_id
join public.discount_types d on d.id = tk.discount_type_id
where tk.status in ('issued', 'boarded', 'no_show')
group by 1, 2, 3;

revoke all on public.analytics_trips, public.analytics_daily, public.analytics_discounts from anon;
grant select on public.analytics_trips, public.analytics_daily, public.analytics_discounts to authenticated;
