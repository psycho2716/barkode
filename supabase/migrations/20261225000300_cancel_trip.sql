-- Cancelling a sailing deals with its bookings: unpaid ones are cancelled, paid ones are owed a refund.
-- Paid reservations stay 'issued' until the money is handed back, so passengers still see them and a
-- restored sailing keeps them.

alter table public.reservations add column refund_due_at timestamptz;
alter table public.reservations add column refunded_at timestamptz;
alter table public.reservations add column refunded_by uuid references public.profiles (id) on delete set null;
create index reservations_refunded_by_idx on public.reservations (refunded_by);
create index reservations_refund_due_idx on public.reservations (company_id) where refund_due_at is not null and refunded_at is null;

create function public.cancel_trip(p_trip_id uuid) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_trip public.trips := private.staff_trip(p_trip_id); -- own company, trip locked
begin
  if not private.is_admin() then raise exception 'Admins only' using errcode = 'insufficient_privilege'; end if;
  if v_trip.status not in ('scheduled', 'boarding') then raise exception 'The sailing is %', v_trip.status; end if;

  with unpaid as (
    update public.reservations set status = 'cancelled'
    where trip_id = p_trip_id and status = 'reserved'
    returning id
  )
  update public.tickets set status = 'cancelled'
  where reservation_id in (select id from unpaid) and status = 'reserved';

  update public.reservations set refund_due_at = now()
  where trip_id = p_trip_id and status = 'issued' and refunded_at is null;

  update public.trips set status = 'cancelled', released = false where id = p_trip_id;
end;
$$;

-- For a cancellation that is called off. Refunds already given stay given; unpaid bookings stay cancelled.
create function public.restore_trip(p_trip_id uuid) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_trip public.trips := private.staff_trip(p_trip_id);
begin
  if not private.is_admin() then raise exception 'Admins only' using errcode = 'insufficient_privilege'; end if;
  if v_trip.status <> 'cancelled' then raise exception 'The sailing is %', v_trip.status; end if;
  if v_trip.departs_at <= now() - interval '3 hours' then raise exception 'That sailing''s time has long passed'; end if;

  update public.reservations set refund_due_at = null where trip_id = p_trip_id and refunded_at is null;
  update public.trips set
    status = case when departs_at <= now() + interval '60 minutes' then 'boarding'::public.trip_status else 'scheduled'::public.trip_status end,
    released = false,
    reopened_at = now()
  where id = p_trip_id;
end;
$$;

-- barKode doesn't move money: this records that the booth handed it back.
create function public.mark_refunded(p_reservation_id uuid) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_trip_id uuid;
  v_res public.reservations;
begin
  if not private.is_staff() then raise exception 'Staff only' using errcode = 'insufficient_privilege'; end if;
  select trip_id into v_trip_id from public.reservations where id = p_reservation_id and company_id = private.my_company();
  if not found then raise exception 'Reservation not found'; end if;
  perform private.staff_trip(v_trip_id); -- trip first, then the reservation, as everywhere
  select * into v_res from public.reservations where id = p_reservation_id for update;
  if v_res.refund_due_at is null or v_res.refunded_at is not null
     or not exists (select 1 from public.trips where id = v_trip_id and status = 'cancelled') then
    raise exception 'No refund is due on this reservation';
  end if;
  update public.reservations set status = 'cancelled', refunded_at = now(), refunded_by = auth.uid() where id = p_reservation_id;
  update public.tickets set status = 'cancelled' where reservation_id = p_reservation_id;
end;
$$;

revoke all on function public.cancel_trip(uuid), public.restore_trip(uuid), public.mark_refunded(uuid) from public, anon;
grant execute on function public.cancel_trip(uuid), public.restore_trip(uuid), public.mark_refunded(uuid) to authenticated;

-- Payment is only taken for a sailing that is still going to leave. (It wasn't checked before.)
create or replace function public.issue_reservation(p_reservation_id uuid) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_res public.reservations;
  v_trip_status public.trip_status;
begin
  if not private.is_staff() then raise exception 'Staff only' using errcode = '42501'; end if;
  -- The trip is locked first, so a cancellation can't slip between the check and the payment.
  select t.status into v_trip_status from public.trips t
  where t.id = (select trip_id from public.reservations where id = p_reservation_id)
  for share;
  select * into v_res from public.reservations where id = p_reservation_id for update;
  if not found or v_res.company_id is distinct from private.my_company() then
    raise exception 'Reservation not found';
  end if;
  if v_trip_status not in ('scheduled', 'boarding') then
    raise exception 'Don''t take payment: the sailing is %', v_trip_status;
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

-- Trips change only through functions that look after their bookings.
revoke update on public.trips from anon, authenticated;

-- A cancelled sailing earns nothing.
create or replace view public.analytics_trips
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
  coalesce(sum(tk.fare_centavos) filter (where tk.status in ('issued', 'boarded', 'no_show') and t.status <> 'cancelled'), 0)::bigint as fare_revenue,
  t.original_departs_at,
  t.departed_at,
  t.arrived_at
from public.trips t
join public.routes r on r.id = t.route_id
join public.ports op on op.id = r.origin_port_id
join public.ports dp on dp.id = r.destination_port_id
join public.vessels v on v.id = t.vessel_id
left join public.tickets tk on tk.trip_id = t.id
where t.company_id = (select private.my_company())
group by t.id, op.name, dp.name, v.name;

create or replace view public.analytics_daily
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
where res.status in ('issued', 'completed') and t.status <> 'cancelled' and res.company_id = (select private.my_company())
group by 1, 2;

create or replace view public.analytics_discounts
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
where tk.status in ('issued', 'boarded', 'no_show') and t.status <> 'cancelled' and tk.company_id = (select private.my_company())
group by 1, 2, 3;
