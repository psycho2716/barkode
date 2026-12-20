-- barKode initial schema (Phase 1).
-- Money is integer centavos (₱1 = 100). Times are timestamptz (UTC), shown in Asia/Manila.
-- Row Level Security is enabled on every table. This migration only grants public read access to
-- schedules, prices and seat counts; account, traveler, reservation and ticket policies come in Phase 2.

-- ---------------------------------------------------------------- enums
create type public.user_role as enum ('passenger', 'staff', 'admin');
create type public.trip_status as enum ('scheduled', 'boarding', 'departed', 'arrived', 'cancelled');
create type public.reservation_status as enum ('reserved', 'issued', 'completed', 'cancelled', 'expired');
create type public.reservation_source as enum ('app', 'walk_in');
create type public.ticket_status as enum ('reserved', 'issued', 'boarded', 'cancelled', 'no_show');
create type public.id_status as enum ('pending', 'verified', 'mismatch');
create type public.id_type as enum (
  'philsys', 'drivers_license', 'passport', 'umid', 'postal_id', 'voters_id',
  'school_id', 'senior_citizen_id', 'pwd_id'
);
create type public.id_verification_result as enum ('verified', 'mismatch', 'needs_review', 'rejected');
create type public.id_verification_method as enum ('automatic', 'staff_review');

-- ---------------------------------------------------------------- helpers
create function public.set_updated_at() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------- shipping information
create table public.ports (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (length(trim(name)) > 0),
  city text,
  created_at timestamptz not null default now()
);

create table public.routes (
  id uuid primary key default gen_random_uuid(),
  origin_port_id uuid not null references public.ports (id),
  destination_port_id uuid not null references public.ports (id),
  duration_min integer not null check (duration_min > 0),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (origin_port_id, destination_port_id),
  check (origin_port_id <> destination_port_id)
);
create index routes_destination_port_id_idx on public.routes (destination_port_id);

create table public.vessels (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (length(trim(name)) > 0),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.accommodation_classes (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (length(trim(name)) > 0),
  sort_order smallint not null default 0,
  created_at timestamptz not null default now()
);

create table public.vessel_seats (
  vessel_id uuid not null references public.vessels (id) on delete cascade,
  class_id uuid not null references public.accommodation_classes (id),
  seats integer not null check (seats > 0),
  primary key (vessel_id, class_id)
);
create index vessel_seats_class_id_idx on public.vessel_seats (class_id);

create table public.fares (
  id uuid primary key default gen_random_uuid(),
  route_id uuid not null references public.routes (id) on delete cascade,
  class_id uuid not null references public.accommodation_classes (id),
  price_centavos integer not null check (price_centavos >= 0),
  updated_at timestamptz not null default now(),
  unique (route_id, class_id)
);
create index fares_class_id_idx on public.fares (class_id);
create trigger fares_set_updated_at before update on public.fares
  for each row execute function public.set_updated_at();

create table public.discount_types (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[a-z_]+$'),
  name text not null,
  percent numeric(5, 2) not null default 0 check (percent between 0 and 100),
  requires_id boolean not null default false,
  min_age smallint check (min_age between 0 and 130),
  required_id_type public.id_type,
  sort_order smallint not null default 0,
  updated_at timestamptz not null default now()
);
create trigger discount_types_set_updated_at before update on public.discount_types
  for each row execute function public.set_updated_at();

create table public.service_rates (
  id uuid primary key default gen_random_uuid(),
  route_id uuid not null references public.routes (id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  price_centavos integer not null check (price_centavos >= 0),
  needs_plate_number boolean not null default true,
  active boolean not null default true,
  updated_at timestamptz not null default now(),
  unique (route_id, name)
);
create trigger service_rates_set_updated_at before update on public.service_rates
  for each row execute function public.set_updated_at();

create table public.trips (
  id uuid primary key default gen_random_uuid(),
  route_id uuid not null references public.routes (id),
  vessel_id uuid not null references public.vessels (id),
  departs_at timestamptz not null,
  status public.trip_status not null default 'scheduled',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (vessel_id, departs_at)
);
create index trips_route_id_departs_at_idx on public.trips (route_id, departs_at);
create index trips_departs_at_idx on public.trips (departs_at);
create trigger trips_set_updated_at before update on public.trips
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------- accounts and travelers
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '',
  phone text,
  role public.user_role not null default 'passenger',
  mismatch_count integer not null default 0 check (mismatch_count >= 0),
  suspended boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger profiles_set_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

create table public.travelers (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.profiles (id) on delete cascade,
  is_account_holder boolean not null default false,
  full_name text not null check (length(trim(full_name)) > 0),
  address text not null default '',
  birth_date date not null,
  contact_number text,
  discount_type_id uuid references public.discount_types (id),
  id_status public.id_status not null default 'pending',
  verified_id_type public.id_type,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index travelers_account_id_idx on public.travelers (account_id);
create index travelers_discount_type_id_idx on public.travelers (discount_type_id);
create unique index travelers_one_account_holder_idx on public.travelers (account_id) where is_account_holder;
create trigger travelers_set_updated_at before update on public.travelers
  for each row execute function public.set_updated_at();

create table public.id_verifications (
  id uuid primary key default gen_random_uuid(),
  traveler_id uuid not null references public.travelers (id) on delete cascade,
  id_type public.id_type not null,
  id_photo_path text not null,
  name_on_id text,
  birth_date_on_id date,
  result public.id_verification_result not null,
  reason text,
  method public.id_verification_method not null default 'automatic',
  reviewed_by uuid references public.profiles (id),
  verified_at timestamptz,
  created_at timestamptz not null default now()
);
create index id_verifications_traveler_id_idx on public.id_verifications (traveler_id);
create index id_verifications_reviewed_by_idx on public.id_verifications (reviewed_by);
create index id_verifications_needs_review_idx on public.id_verifications (created_at) where result = 'needs_review';

-- ---------------------------------------------------------------- reservations and tickets
create table public.reservations (
  id uuid primary key default gen_random_uuid(),
  account_id uuid references public.profiles (id) on delete set null,
  trip_id uuid not null references public.trips (id),
  status public.reservation_status not null default 'reserved',
  source public.reservation_source not null,
  total_centavos integer not null default 0 check (total_centavos >= 0),
  expires_at timestamptz,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- App reservations belong to an account; walk-ins are entered by staff.
  check (source = 'walk_in' or account_id is not null)
);
create index reservations_account_id_idx on public.reservations (account_id);
create index reservations_trip_id_idx on public.reservations (trip_id);
create index reservations_created_by_idx on public.reservations (created_by);
create trigger reservations_set_updated_at before update on public.reservations
  for each row execute function public.set_updated_at();

create table public.reservation_services (
  id uuid primary key default gen_random_uuid(),
  reservation_id uuid not null references public.reservations (id) on delete cascade,
  service_rate_id uuid not null references public.service_rates (id),
  -- Name and price are copied so later rate changes don't alter the reservation.
  name text not null,
  quantity integer not null default 1 check (quantity between 1 and 20),
  plate_number text,
  price_centavos integer not null check (price_centavos >= 0),
  created_at timestamptz not null default now()
);
create index reservation_services_reservation_id_idx on public.reservation_services (reservation_id);
create index reservation_services_service_rate_id_idx on public.reservation_services (service_rate_id);

create table public.tickets (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips (id),
  reservation_id uuid not null references public.reservations (id) on delete cascade,
  traveler_id uuid references public.travelers (id) on delete set null,
  -- Manifest details copied at reservation time.
  full_name text not null,
  address text not null default '',
  age smallint not null check (age between 0 and 130),
  contact_number text,
  class_id uuid not null references public.accommodation_classes (id),
  discount_type_id uuid not null references public.discount_types (id),
  fare_centavos integer not null check (fare_centavos >= 0),
  status public.ticket_status not null default 'reserved',
  entered_by uuid references public.profiles (id) on delete set null,
  issued_by uuid references public.profiles (id) on delete set null,
  issued_at timestamptz,
  boarded_by uuid references public.profiles (id) on delete set null,
  boarded_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index tickets_trip_id_idx on public.tickets (trip_id);
create index tickets_reservation_id_idx on public.tickets (reservation_id);
create index tickets_traveler_id_idx on public.tickets (traveler_id);
create index tickets_class_id_idx on public.tickets (class_id);
create index tickets_discount_type_id_idx on public.tickets (discount_type_id);
create index tickets_entered_by_idx on public.tickets (entered_by);
create index tickets_issued_by_idx on public.tickets (issued_by);
create index tickets_boarded_by_idx on public.tickets (boarded_by);
create trigger tickets_set_updated_at before update on public.tickets
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------- seat counts
-- Seats per trip and class, kept current by triggers. A table rather than an aggregate view because:
--   * passengers can't read other people's tickets under RLS, so a view over tickets would undercount;
--   * Supabase Realtime streams table changes, so every screen sees seat counts move live;
--   * the check constraint makes overbooking impossible even if two bookings race.
create table public.trip_seat_counts (
  trip_id uuid not null references public.trips (id) on delete cascade,
  class_id uuid not null references public.accommodation_classes (id),
  capacity integer not null check (capacity >= 0),
  taken integer not null default 0 check (taken >= 0),
  primary key (trip_id, class_id),
  constraint trip_seat_counts_no_overbooking check (taken <= capacity)
);
create index trip_seat_counts_class_id_idx on public.trip_seat_counts (class_id);

-- When a trip is created or moved to another vessel, (re)build its capacity rows from vessel_seats.
create function public.sync_trip_seat_capacity() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.trip_seat_counts (trip_id, class_id, capacity)
  select new.id, vs.class_id, vs.seats
  from public.vessel_seats vs
  where vs.vessel_id = new.vessel_id
  on conflict (trip_id, class_id) do update set capacity = excluded.capacity;

  -- Classes the new vessel lacks keep their row (and taken count) at capacity 0 if seats are held,
  -- which the no-overbooking check then rejects, so staff must move those passengers first.
  update public.trip_seat_counts c
  set capacity = 0
  where c.trip_id = new.id
    and not exists (select 1 from public.vessel_seats vs where vs.vessel_id = new.vessel_id and vs.class_id = c.class_id);
  delete from public.trip_seat_counts c where c.trip_id = new.id and c.capacity = 0 and c.taken = 0;
  return null;
end;
$$;
create trigger trips_sync_seat_capacity
  after insert or update of vessel_id on public.trips
  for each row execute function public.sync_trip_seat_capacity();

-- When a vessel's seat plan changes, update capacity on its trips that haven't departed.
create function public.sync_vessel_seat_capacity() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_vessel uuid := coalesce(new.vessel_id, old.vessel_id);
  v_class uuid := coalesce(new.class_id, old.class_id);
begin
  if tg_op = 'DELETE' then
    update public.trip_seat_counts c set capacity = 0
    from public.trips t
    where c.trip_id = t.id and t.vessel_id = v_vessel and c.class_id = v_class and t.status in ('scheduled', 'boarding');
    delete from public.trip_seat_counts c using public.trips t
    where c.trip_id = t.id and t.vessel_id = v_vessel and c.class_id = v_class and c.taken = 0 and c.capacity = 0;
  else
    insert into public.trip_seat_counts (trip_id, class_id, capacity)
    select t.id, new.class_id, new.seats
    from public.trips t
    where t.vessel_id = v_vessel and t.status in ('scheduled', 'boarding')
    on conflict (trip_id, class_id) do update set capacity = excluded.capacity;
  end if;
  return null;
end;
$$;
create trigger vessel_seats_sync_capacity
  after insert or update or delete on public.vessel_seats
  for each row execute function public.sync_vessel_seat_capacity();

-- Keep `taken` equal to the number of seat-holding tickets (reserved, issued, boarded).
create function public.sync_ticket_seat_counts() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  old_holds boolean := tg_op in ('UPDATE', 'DELETE') and old.status in ('reserved', 'issued', 'boarded');
  new_holds boolean := tg_op in ('INSERT', 'UPDATE') and new.status in ('reserved', 'issued', 'boarded');
begin
  if old_holds and (not new_holds or old.trip_id <> new.trip_id or old.class_id <> new.class_id) then
    update public.trip_seat_counts set taken = taken - 1
    where trip_id = old.trip_id and class_id = old.class_id;
  end if;
  if new_holds and (not old_holds or old.trip_id <> new.trip_id or old.class_id <> new.class_id) then
    update public.trip_seat_counts set taken = taken + 1
    where trip_id = new.trip_id and class_id = new.class_id;
    if not found then
      raise exception 'This vessel has no % seats on trip %', new.class_id, new.trip_id
        using errcode = 'check_violation';
    end if;
  end if;
  return null;
end;
$$;
create trigger tickets_sync_seat_counts
  after insert or update of status, trip_id, class_id or delete on public.tickets
  for each row execute function public.sync_ticket_seat_counts();

-- Trigger functions are not meant to be called through the API.
revoke execute on function public.sync_trip_seat_capacity() from public, anon, authenticated;
revoke execute on function public.sync_vessel_seat_capacity() from public, anon, authenticated;
revoke execute on function public.sync_ticket_seat_counts() from public, anon, authenticated;
revoke execute on function public.set_updated_at() from public, anon, authenticated;

-- ---------------------------------------------------------------- views
-- Seats left per trip and class: read by the app and the dashboard.
create view public.trip_availability
with (security_invoker = true)
as
select
  c.trip_id,
  c.class_id,
  t.route_id,
  t.departs_at,
  t.status as trip_status,
  c.capacity,
  c.taken,
  c.capacity - c.taken as seats_left
from public.trip_seat_counts c
join public.trips t on t.id = c.trip_id;

-- What the ESP32 counter needs and nothing more: upcoming trips per origin port with seats left.
create view public.counter_board
with (security_invoker = true)
as
select
  t.id as trip_id,
  r.origin_port_id,
  t.departs_at,
  coalesce(sum(c.capacity - c.taken), 0)::integer as seats_left
from public.trips t
join public.routes r on r.id = t.route_id
left join public.trip_seat_counts c on c.trip_id = t.id
where t.status in ('scheduled', 'boarding')
group by t.id, r.origin_port_id, t.departs_at;

-- ---------------------------------------------------------------- row level security
alter table public.ports enable row level security;
alter table public.routes enable row level security;
alter table public.vessels enable row level security;
alter table public.accommodation_classes enable row level security;
alter table public.vessel_seats enable row level security;
alter table public.fares enable row level security;
alter table public.discount_types enable row level security;
alter table public.service_rates enable row level security;
alter table public.trips enable row level security;
alter table public.trip_seat_counts enable row level security;
alter table public.profiles enable row level security;
alter table public.travelers enable row level security;
alter table public.id_verifications enable row level security;
alter table public.reservations enable row level security;
alter table public.reservation_services enable row level security;
alter table public.tickets enable row level security;

-- Schedules, prices and seat counts are public (the app shows them before sign-in; the counter has no account).
create policy "Anyone can read ports" on public.ports for select to anon, authenticated using (true);
create policy "Anyone can read routes" on public.routes for select to anon, authenticated using (true);
create policy "Anyone can read vessels" on public.vessels for select to anon, authenticated using (true);
create policy "Anyone can read classes" on public.accommodation_classes for select to anon, authenticated using (true);
create policy "Anyone can read vessel seats" on public.vessel_seats for select to anon, authenticated using (true);
create policy "Anyone can read fares" on public.fares for select to anon, authenticated using (true);
create policy "Anyone can read discount types" on public.discount_types for select to anon, authenticated using (true);
create policy "Anyone can read service rates" on public.service_rates for select to anon, authenticated using (true);
create policy "Anyone can read trips" on public.trips for select to anon, authenticated using (true);
create policy "Anyone can read seat counts" on public.trip_seat_counts for select to anon, authenticated using (true);
-- profiles, travelers, id_verifications, reservations, reservation_services and tickets have no policies yet,
-- so only the service role can reach them until Phase 2 adds per-role policies.

-- Only reads are offered to API roles for now; writes go through Phase 2 policies and functions.
revoke insert, update, delete, truncate on all tables in schema public from anon, authenticated;
grant select on public.trip_availability, public.counter_board to anon, authenticated;

-- ---------------------------------------------------------------- realtime
alter publication supabase_realtime add table public.trips, public.trip_seat_counts, public.fares, public.service_rates;
