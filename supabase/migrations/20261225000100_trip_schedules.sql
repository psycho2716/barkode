-- Weekly timetables. A ferry line sails the same departures week after week, so admins set "12:00 PM on
-- these days" once, and the dated trips (which reservations, seat counts and manifests hang on) are made
-- from it ahead of time.

create table public.trip_schedules (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  route_id uuid not null references public.routes (id),
  vessel_id uuid not null references public.vessels (id),
  departs_time time not null check (departs_time = date_trunc('minute', departs_time::interval)::time), -- Manila
  days smallint[] not null check (cardinality(days) between 1 and 7 and days <@ array[1, 2, 3, 4, 5, 6, 7]::smallint[]), -- ISO: 1 = Monday
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index trip_schedules_company_id_idx on public.trip_schedules (company_id);
create index trip_schedules_route_id_idx on public.trip_schedules (route_id);
create index trip_schedules_vessel_id_idx on public.trip_schedules (vessel_id);
create trigger trip_schedules_set_updated_at before update on public.trip_schedules
  for each row execute function public.set_updated_at();

-- The company is the route's, and the vessel must be its own.
create function private.set_schedule_company() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  select r.company_id into new.company_id from public.routes r where r.id = new.route_id;
  if not exists (select 1 from public.vessels v where v.id = new.vessel_id and v.company_id = new.company_id) then
    raise exception 'That vessel belongs to another company' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
revoke all on function private.set_schedule_company() from public, anon, authenticated;
create trigger trip_schedules_set_company before insert or update on public.trip_schedules
  for each row execute function private.set_schedule_company();

-- Read by the company's staff; written only through the functions below.
alter table public.trip_schedules enable row level security;
revoke all on public.trip_schedules from anon, authenticated;
grant select on public.trip_schedules to authenticated;
create policy "Staff read their company's schedules" on public.trip_schedules for select to authenticated
  using (company_id = (select private.my_company()));

-- A trip made from a timetable remembers which one and for which Manila date: at most one per date, so
-- changing the time never adds a second sailing to a day that keeps a booked one.
alter table public.trips add column schedule_id uuid references public.trip_schedules (id) on delete set null;
alter table public.trips add column schedule_date date;
-- Set when a timetable change cancelled the trip (not an admin), so changing back can bring it back.
alter table public.trips add column released boolean not null default false;
create unique index trips_schedule_date_key on public.trips (schedule_id, schedule_date);

create function private.check_trip_schedule() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.schedule_id is not null and not exists (
    select 1 from public.trip_schedules s where s.id = new.schedule_id and s.company_id = new.company_id
  ) then
    raise exception 'That schedule belongs to another company' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
revoke all on function private.check_trip_schedule() from public, anon, authenticated;
-- Named to run after trips_set_company (triggers fire in name order).
create trigger trips_verify_schedule before insert or update of schedule_id on public.trips
  for each row execute function private.check_trip_schedule();

-- Make the trips for today and the next 59 days. Safe to run again: a date that already has its trip,
-- cancelled or not, is left alone. A matching trip added by hand is adopted rather than doubled.
create function private.generate_scheduled_trips(p_schedule uuid default null) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'Asia/Manila')::date;
  r record;
begin
  for r in
    select s.id, s.route_id, s.vessel_id, v_today + n as day, ((v_today + n) + s.departs_time) at time zone 'Asia/Manila' as departs_at
    from public.trip_schedules s
    join public.routes rt on rt.id = s.route_id and rt.active
    join public.vessels v on v.id = s.vessel_id and v.active
    cross join generate_series(0, 59) as n
    where (p_schedule is null or s.id = p_schedule)
      and extract(isodow from v_today + n)::smallint = any (s.days)
      and ((v_today + n) + s.departs_time) at time zone 'Asia/Manila' > now()
  loop
    continue when exists (select 1 from public.trips t where t.schedule_id = r.id and t.schedule_date = r.day);
    update public.trips set schedule_id = r.id, schedule_date = r.day,
      status = case when released then 'scheduled' else status end, released = false
    where schedule_id is null and route_id = r.route_id and vessel_id = r.vessel_id and departs_at = r.departs_at;
    if not found then
      insert into public.trips (route_id, vessel_id, departs_at, schedule_id, schedule_date)
      values (r.route_id, r.vessel_id, r.departs_at, r.id, r.day)
      on conflict do nothing;
    end if;
  end loop;
end;
$$;
revoke all on function private.generate_scheduled_trips(uuid) from public, anon, authenticated;

-- Before a timetable changes or goes: clear the coming trips that no longer fit it. A trip with passengers
-- stays as booked (the count is returned so the admin can be told); one with only cancelled or expired
-- bookings is cancelled and kept on record; an untouched one is deleted.
create function private.release_schedule_trips(p_schedule uuid, p_all boolean) returns integer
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
        and tr.departs_at = (tr.schedule_date + s.departs_time) at time zone 'Asia/Manila'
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
revoke all on function private.release_schedule_trips(uuid, boolean) from public, anon, authenticated;

-- Add (p_id null) or change a timetable row, and bring the coming trips in line with it.
create function public.save_trip_schedule(p_id uuid, p_route_id uuid, p_vessel_id uuid, p_time time, p_days smallint[]) returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_company uuid := private.my_company();
  v_days smallint[] := (select array_agg(distinct d order by d) from unnest(p_days) as d);
  v_id uuid := p_id;
  v_kept integer := 0;
begin
  if not private.is_admin() or v_company is null then raise exception 'Admins only' using errcode = 'insufficient_privilege'; end if;
  if v_days is null then raise exception 'Pick at least one day'; end if;
  if not exists (select 1 from public.routes r where r.id = p_route_id and r.company_id = v_company)
     or not exists (select 1 from public.vessels v where v.id = p_vessel_id and v.company_id = v_company) then
    raise exception 'Pick your own route and vessel';
  end if;
  -- One admin at a time per company, so two saves can't both pass the clash check.
  perform 1 from public.companies where id = v_company for update;
  if exists (
    select 1 from public.trip_schedules s
    where s.company_id = v_company and s.id is distinct from p_id and s.vessel_id = p_vessel_id
      and s.departs_time = p_time and s.days && v_days
  ) then
    raise exception 'That vessel already leaves at that time on one of those days';
  end if;

  if p_id is null then
    insert into public.trip_schedules (route_id, vessel_id, departs_time, days)
    values (p_route_id, p_vessel_id, p_time, v_days) returning id into v_id;
  else
    update public.trip_schedules set route_id = p_route_id, vessel_id = p_vessel_id, departs_time = p_time, days = v_days
    where id = p_id and company_id = v_company;
    if not found then raise exception 'That schedule is gone'; end if;
    v_kept := private.release_schedule_trips(p_id, false);
  end if;
  perform private.generate_scheduled_trips(v_id);
  return v_kept;
end;
$$;

create function public.remove_trip_schedule(p_id uuid) returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_kept integer;
begin
  if not private.is_admin() or not exists (
    select 1 from public.trip_schedules where id = p_id and company_id = private.my_company()
  ) then
    raise exception 'That schedule is gone' using errcode = 'insufficient_privilege';
  end if;
  v_kept := private.release_schedule_trips(p_id, true);
  delete from public.trip_schedules where id = p_id;
  return v_kept;
end;
$$;

revoke all on function public.save_trip_schedule(uuid, uuid, uuid, time, smallint[]) from public, anon;
revoke all on function public.remove_trip_schedule(uuid) from public, anon;
grant execute on function public.save_trip_schedule(uuid, uuid, uuid, time, smallint[]) to authenticated;
grant execute on function public.remove_trip_schedule(uuid) to authenticated;

-- Each night, shortly after midnight in Manila, add the day that has come into range. A job of its own, so
-- a failure here can't hold up expiries and departures.
select cron.schedule('barkode-timetable', '10 16 * * *', 'select private.generate_scheduled_trips()');
