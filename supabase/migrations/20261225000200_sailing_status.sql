-- Staff say when a sailing is delayed, has left and has arrived. The clock is now only a fallback for when
-- nobody does.

-- departs_at stays the time everyone reads (app, booking cut-off, booth, manifests): a delay moves it and
-- keeps the time first announced. departed_at and arrived_at are set only by staff; a departed or arrived
-- trip without them was closed by the clock. (Who pressed isn't kept here: anyone can read trips.)
alter table public.trips add column original_departs_at timestamptz;
alter table public.trips add column departed_at timestamptz;
alter table public.trips add column arrived_at timestamptz;
-- When staff undid a departure: the clock waits afresh from then, or it would close the sailing again at once.
alter table public.trips add column reopened_at timestamptz;

-- Unpaid reservations lapse, then whoever paid but didn't board is a no-show (in that order: no-shows count
-- as paid in analytics).
create function private.depart_trip(p_trip uuid) returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  with expired as (
    update public.reservations set status = 'expired'
    where trip_id = p_trip and status = 'reserved'
    returning id
  )
  update public.tickets set status = 'cancelled'
  where reservation_id in (select id from expired) and status = 'reserved';

  update public.tickets set status = 'no_show' where trip_id = p_trip and status in ('reserved', 'issued');
  update public.trips set status = 'departed' where id = p_trip;
end;
$$;

create function private.arrive_trip(p_trip uuid) returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.trips set status = 'arrived' where id = p_trip;
  update public.reservations set status = 'completed' where trip_id = p_trip and status = 'issued';
end;
$$;

-- The trip, locked, if the caller is staff of the company that sails it.
create function private.staff_trip(p_trip uuid) returns public.trips
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_trip public.trips;
begin
  select * into v_trip from public.trips where id = p_trip and company_id = private.my_company() for update;
  if not found or not private.is_staff() then
    raise exception 'That sailing isn''t yours to change' using errcode = 'insufficient_privilege';
  end if;
  return v_trip;
end;
$$;
revoke all on function private.depart_trip(uuid), private.arrive_trip(uuid), private.staff_trip(uuid) from public, anon, authenticated;

-- A later departure time, or the original one again to clear a delay.
create function public.delay_trip(p_trip_id uuid, p_departs_at timestamptz) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_trip public.trips := private.staff_trip(p_trip_id);
  v_original timestamptz := coalesce(v_trip.original_departs_at, v_trip.departs_at);
begin
  if v_trip.status not in ('scheduled', 'boarding') then raise exception 'The sailing is %', v_trip.status; end if;
  if p_departs_at <= now() then raise exception 'Pick a time that is still to come'; end if;
  if p_departs_at < v_original then raise exception 'A delay can''t be earlier than the announced time'; end if;
  if p_departs_at > v_original + interval '72 hours' then raise exception 'For more than three days, cancel the sailing instead'; end if;

  begin
    update public.trips set
      departs_at = p_departs_at,
      original_departs_at = nullif(v_original, p_departs_at),
      status = case
        when p_departs_at <= now() + interval '60 minutes' then 'boarding'
        when exists (select 1 from public.tickets k where k.trip_id = p_trip_id and k.status = 'boarded') then v_trip.status
        else 'scheduled'
      end
    where id = p_trip_id;
  exception when unique_violation then
    raise exception 'That vessel already has a sailing at that time';
  end;

  -- Still-open unpaid reservations follow the new time.
  update public.reservations set expires_at = p_departs_at - interval '30 minutes'
  where trip_id = p_trip_id and status = 'reserved' and expires_at > now();
end;
$$;

create function public.mark_departed(p_trip_id uuid) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_trip public.trips := private.staff_trip(p_trip_id);
begin
  -- Boarding, or past its time without having been moved to boarding.
  if not (v_trip.status = 'boarding' or (v_trip.status = 'scheduled' and v_trip.departs_at <= now())) then
    raise exception 'Only a boarding sailing can leave';
  end if;
  perform private.depart_trip(p_trip_id);
  update public.trips set departed_at = now() where id = p_trip_id;
end;
$$;

-- For a mis-tap: back to boarding, and paid passengers are no longer no-shows. Reservations that lapsed stay lapsed.
create function public.undo_departed(p_trip_id uuid) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_trip public.trips := private.staff_trip(p_trip_id);
begin
  if v_trip.status <> 'departed' then raise exception 'The sailing is %', v_trip.status; end if;
  update public.tickets k set status = 'issued'
  from public.reservations r
  where r.id = k.reservation_id and r.status = 'issued' and k.trip_id = p_trip_id and k.status = 'no_show';
  update public.trips set status = 'boarding', departed_at = null, reopened_at = now() where id = p_trip_id;
end;
$$;

create function public.mark_arrived(p_trip_id uuid) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_trip public.trips := private.staff_trip(p_trip_id);
begin
  if v_trip.status <> 'departed' then raise exception 'Mark it departed first'; end if;
  perform private.arrive_trip(p_trip_id);
  update public.trips set arrived_at = now() where id = p_trip_id;
end;
$$;

revoke all on function public.delay_trip(uuid, timestamptz), public.mark_departed(uuid), public.undo_departed(uuid), public.mark_arrived(uuid) from public, anon;
grant execute on function public.delay_trip(uuid, timestamptz), public.mark_departed(uuid), public.undo_departed(uuid), public.mark_arrived(uuid) to authenticated;

-- Every 5 minutes. Departure and arrival now wait three hours for staff before the clock steps in.
create or replace function private.run_maintenance() returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_trip uuid;
begin
  update public.trips set status = 'boarding'
  where status = 'scheduled' and departs_at <= now() + interval '60 minutes';

  with expired as (
    update public.reservations set status = 'expired'
    where status = 'reserved' and expires_at <= now()
    returning id
  )
  update public.tickets set status = 'cancelled'
  where reservation_id in (select id from expired) and status = 'reserved';

  for v_trip in
    select id from public.trips
    where status in ('scheduled', 'boarding') and greatest(departs_at, reopened_at) <= now() - interval '3 hours'
    for update skip locked
  loop
    perform private.depart_trip(v_trip);
  end loop;

  for v_trip in
    select t.id from public.trips t join public.routes r on r.id = t.route_id
    where t.status = 'departed'
      -- A sailing the clock departed counts as leaving three hours late, so staff have time to undo it.
      and coalesce(t.departed_at, greatest(t.departs_at, t.reopened_at) + interval '3 hours') + make_interval(mins => r.duration_min) + interval '3 hours' <= now()
    for update of t skip locked
  loop
    perform private.arrive_trip(v_trip);
  end loop;
end;
$$;

-- A delayed sailing still belongs to its timetable row.
create or replace function private.release_schedule_trips(p_schedule uuid, p_all boolean) returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_kept integer := 0;
  t record;
begin
  for t in
    select tr.id from public.trips tr
    join public.trip_schedules s on s.id = tr.schedule_id
    where s.id = p_schedule and tr.departs_at > now() and tr.status in ('scheduled', 'boarding')
      and (p_all or not (
        tr.route_id = s.route_id and tr.vessel_id = s.vessel_id
        -- A delayed sailing still fits if its original time does.
        and coalesce(tr.original_departs_at, tr.departs_at) = (tr.schedule_date + s.departs_time) at time zone 'Asia/Manila'
        and extract(isodow from tr.schedule_date)::smallint = any (s.days)))
    for update of tr -- create_reservation locks the trip too, so no booking slips in between
  loop
    if exists (select 1 from public.tickets k where k.trip_id = t.id and k.status <> 'cancelled') then
      v_kept := v_kept + 1;
    elsif exists (select 1 from public.reservations x where x.trip_id = t.id) then
      update public.trips set status = 'cancelled', schedule_id = null, released = true where id = t.id;
    else
      delete from public.trips where id = t.id;
    end if;
  end loop;
  return v_kept;
end;
$$;

-- The manifest list needs to say what is delayed and what staff confirmed.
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
  coalesce(sum(tk.fare_centavos) filter (where tk.status in ('issued', 'boarded', 'no_show')), 0)::bigint as fare_revenue,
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
