-- Multi-company: barKode serves many ferry companies. Each company registers itself on the web, and its
-- admin and booth staff manage only the company's own vessels, classes, fares, discounts, routes, trips,
-- reservations and tickets. Ports are shared places. Passengers and their travelers are global.
-- The existing sample data moves to a "Sample Ferry Lines" company.

-- ---------------------------------------------------------------- companies
create table public.companies (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 2 and 120),
  registration_no text check (registration_no is null or length(registration_no) <= 80),
  contact_email text not null check (contact_email ~ '^[^@\s]+@[^@\s]+$'),
  contact_phone text check (contact_phone is null or length(contact_phone) <= 30),
  address text check (address is null or length(address) <= 300),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index companies_name_unique_idx on public.companies (lower(trim(name)));
create index companies_created_by_idx on public.companies (created_by);
create trigger companies_set_updated_at before update on public.companies
  for each row execute function public.set_updated_at();

insert into public.companies (id, name, contact_email, address)
values ('5a3b1e00-0000-4000-8000-000000000001', 'Sample Ferry Lines', 'sample@barkode.invalid', 'Batangas City');

-- ---------------------------------------------------------------- who belongs to which company
alter table public.profiles add column company_id uuid references public.companies (id) on delete set null;
create index profiles_company_id_idx on public.profiles (company_id);
update public.profiles set company_id = '5a3b1e00-0000-4000-8000-000000000001' where role in ('staff', 'admin');
-- Passengers belong to no company; staff and admins to exactly one.
alter table public.profiles add constraint profiles_company_matches_role
  check ((role = 'passenger') = (company_id is null));

-- The signed-in staff member's or admin's company (null for passengers and anon).
create function private.my_company() returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select p.company_id from public.profiles p
  where p.id = (select auth.uid()) and p.role in ('staff', 'admin');
$$;
revoke all on function private.my_company() from public;
grant execute on function private.my_company() to anon, authenticated, service_role;

-- ---------------------------------------------------------------- company-owned reference data
do $$
declare
  t text;
begin
  foreach t in array array['vessels', 'accommodation_classes', 'discount_types', 'routes', 'trips', 'reservations', 'tickets'] loop
    execute format('alter table public.%I add column company_id uuid references public.companies (id) on delete cascade', t);
    execute format('update public.%I set company_id = %L', t, '5a3b1e00-0000-4000-8000-000000000001');
    execute format('alter table public.%I alter column company_id set not null', t);
    execute format('create index %I on public.%I (company_id)', t || '_company_id_idx', t);
  end loop;
end;
$$;
-- Admin screens insert without naming the company; it defaults to theirs (and RLS checks it).
alter table public.vessels alter column company_id set default private.my_company();
alter table public.accommodation_classes alter column company_id set default private.my_company();
alter table public.discount_types alter column company_id set default private.my_company();
alter table public.routes alter column company_id set default private.my_company();

-- Names and codes are unique per company now, not globally.
alter table public.vessels drop constraint vessels_name_key;
alter table public.vessels add constraint vessels_company_name_key unique (company_id, name);
alter table public.accommodation_classes drop constraint accommodation_classes_name_key;
alter table public.accommodation_classes add constraint accommodation_classes_company_name_key unique (company_id, name);
alter table public.discount_types drop constraint discount_types_code_key;
alter table public.discount_types add constraint discount_types_company_code_key unique (company_id, code);
alter table public.routes drop constraint routes_origin_port_id_destination_port_id_key;
alter table public.routes add constraint routes_company_ports_key unique (company_id, origin_port_id, destination_port_id);

-- Trips, reservations and tickets take their company from the route / trip, and a trip's vessel must be the
-- company's own.
create function private.set_company_from_parent() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_table_name = 'trips' then
    select r.company_id into new.company_id from public.routes r where r.id = new.route_id;
    if not exists (select 1 from public.vessels v where v.id = new.vessel_id and v.company_id = new.company_id) then
      raise exception 'That vessel belongs to another company' using errcode = 'check_violation';
    end if;
  else
    select t.company_id into new.company_id from public.trips t where t.id = new.trip_id;
  end if;
  return new;
end;
$$;
revoke all on function private.set_company_from_parent() from public, anon, authenticated;
create trigger trips_set_company before insert or update of route_id, vessel_id on public.trips
  for each row execute function private.set_company_from_parent();
create trigger reservations_set_company before insert on public.reservations
  for each row execute function private.set_company_from_parent();
create trigger tickets_set_company before insert on public.tickets
  for each row execute function private.set_company_from_parent();

-- A vessel's seats, a route's fares and services must use the same company's classes.
create function private.check_same_company() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner uuid;
begin
  if tg_table_name = 'vessel_seats' then
    select company_id into v_owner from public.vessels where id = new.vessel_id;
  else
    select company_id into v_owner from public.routes where id = new.route_id;
  end if;
  if tg_table_name in ('vessel_seats', 'fares')
     and not exists (select 1 from public.accommodation_classes c where c.id = new.class_id and c.company_id = v_owner) then
    raise exception 'That class belongs to another company' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
revoke all on function private.check_same_company() from public, anon, authenticated;
create trigger vessel_seats_same_company before insert or update on public.vessel_seats
  for each row execute function private.check_same_company();
create trigger fares_same_company before insert or update on public.fares
  for each row execute function private.check_same_company();

-- ---------------------------------------------------------------- default classes and discounts per company
-- The fare rules (who qualifies) are the same for everyone; each company sets its own names and percents.
create function private.seed_company_defaults() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.discount_types (company_id, code, name, percent, requires_id, min_age, required_id_type, sort_order) values
    (new.id, 'regular', 'Regular', 0, false, null, null, 1),
    (new.id, 'student', 'Student', 20, true, null, 'school_id', 2),
    (new.id, 'senior', 'Senior citizen', 20, true, 60, null, 3),
    (new.id, 'pwd', 'Person with disability', 20, true, null, 'pwd_id', 4);
  insert into public.accommodation_classes (company_id, name, sort_order) values
    (new.id, 'Economy', 1), (new.id, 'Tourist', 2), (new.id, 'Business', 3);
  return null;
end;
$$;
revoke all on function private.seed_company_defaults() from public, anon, authenticated;
create trigger companies_seed_defaults after insert on public.companies
  for each row execute function private.seed_company_defaults();

-- Admins edit a discount's name and percent only; the eligibility rules stay the same everywhere.
create or replace function private.protect_discount_code() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    -- Allowed only as part of deleting the whole company (the cascade runs after the company row is gone).
    if old.code in ('regular', 'student', 'senior', 'pwd')
       and exists (select 1 from public.companies c where c.id = old.company_id) then
      raise exception 'The standard fare types cannot be deleted; set a percent instead';
    end if;
    return old;
  end if;
  if new.code <> old.code or new.requires_id is distinct from old.requires_id or new.min_age is distinct from old.min_age
     or new.required_id_type is distinct from old.required_id_type or new.company_id <> old.company_id then
    raise exception 'Only the name and percent of a fare type can change';
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------- travelers request a fare type by code
alter table public.travelers add column discount_code text not null default 'regular'
  check (discount_code in ('regular', 'student', 'senior', 'pwd'));
update public.travelers t set discount_code = d.code from public.discount_types d where d.id = t.discount_type_id;
alter table public.travelers drop column discount_type_id;
grant insert (discount_code) on public.travelers to authenticated;
grant update (discount_code) on public.travelers to authenticated;

-- ---------------------------------------------------------------- companies: RLS
alter table public.companies enable row level security;
create policy "Anyone can read companies" on public.companies for select to anon, authenticated using (true);
create policy "Admins update their company" on public.companies for update to authenticated
  using ((select private.is_admin()) and id = (select private.my_company()))
  with check ((select private.is_admin()) and id = (select private.my_company()));
grant update (name, registration_no, contact_email, contact_phone, address) on public.companies to authenticated;
revoke insert, delete, truncate on public.companies from anon, authenticated;

-- Is a company name free? (The registration form asks before signing up.)
create function public.company_name_available(p_name text) returns boolean
language sql
stable
set search_path = ''
as $$
  select not exists (select 1 from public.companies where lower(trim(name)) = lower(trim(p_name)));
$$;
grant execute on function public.company_name_available(text) to anon, authenticated;

-- ---------------------------------------------------------------- admin write policies, now per company
do $$
declare
  t text;
begin
  foreach t in array array['vessels', 'accommodation_classes', 'discount_types', 'routes', 'trips'] loop
    execute format('drop policy "Admins can insert %1$s" on public.%1$I', t);
    execute format('drop policy "Admins can update %1$s" on public.%1$I', t);
    execute format('drop policy "Admins can delete %1$s" on public.%1$I', t);
    execute format('create policy "Company admins insert %1$s" on public.%1$I for insert to authenticated with check ((select private.is_admin()) and company_id = (select private.my_company()))', t);
    execute format('create policy "Company admins update %1$s" on public.%1$I for update to authenticated using ((select private.is_admin()) and company_id = (select private.my_company())) with check ((select private.is_admin()) and company_id = (select private.my_company()))', t);
    execute format('create policy "Company admins delete %1$s" on public.%1$I for delete to authenticated using ((select private.is_admin()) and company_id = (select private.my_company()))', t);
  end loop;
end;
$$;

drop policy "Admins can insert vessel_seats" on public.vessel_seats;
drop policy "Admins can update vessel_seats" on public.vessel_seats;
drop policy "Admins can delete vessel_seats" on public.vessel_seats;
create policy "Company admins insert vessel seats" on public.vessel_seats for insert to authenticated
  with check ((select private.is_admin()) and exists (select 1 from public.vessels v where v.id = vessel_id and v.company_id = (select private.my_company())));
create policy "Company admins update vessel seats" on public.vessel_seats for update to authenticated
  using ((select private.is_admin()) and exists (select 1 from public.vessels v where v.id = vessel_id and v.company_id = (select private.my_company())))
  with check ((select private.is_admin()) and exists (select 1 from public.vessels v where v.id = vessel_id and v.company_id = (select private.my_company())));
create policy "Company admins delete vessel seats" on public.vessel_seats for delete to authenticated
  using ((select private.is_admin()) and exists (select 1 from public.vessels v where v.id = vessel_id and v.company_id = (select private.my_company())));

do $$
declare
  t text;
begin
  foreach t in array array['fares', 'service_rates'] loop
    execute format('drop policy "Admins can insert %1$s" on public.%1$I', t);
    execute format('drop policy "Admins can update %1$s" on public.%1$I', t);
    execute format('drop policy "Admins can delete %1$s" on public.%1$I', t);
    execute format('create policy "Company admins insert %1$s" on public.%1$I for insert to authenticated with check ((select private.is_admin()) and exists (select 1 from public.routes r where r.id = route_id and r.company_id = (select private.my_company())))', t);
    execute format('create policy "Company admins update %1$s" on public.%1$I for update to authenticated using ((select private.is_admin()) and exists (select 1 from public.routes r where r.id = route_id and r.company_id = (select private.my_company()))) with check ((select private.is_admin()) and exists (select 1 from public.routes r where r.id = route_id and r.company_id = (select private.my_company())))', t);
    execute format('create policy "Company admins delete %1$s" on public.%1$I for delete to authenticated using ((select private.is_admin()) and exists (select 1 from public.routes r where r.id = route_id and r.company_id = (select private.my_company())))', t);
  end loop;
end;
$$;

-- Ports are shared: any company admin can add one; nobody edits or deletes them through the API.
drop policy "Admins can insert ports" on public.ports;
drop policy "Admins can update ports" on public.ports;
drop policy "Admins can delete ports" on public.ports;
create policy "Company admins add ports" on public.ports for insert to authenticated with check ((select private.is_admin()));
revoke update, delete on public.ports from authenticated;

-- ---------------------------------------------------------------- personal data: a company sees only its own passengers
drop policy "Users read their own profile; staff read all" on public.profiles;
create policy "Own profile; staff see their company and its passengers" on public.profiles
  for select to authenticated
  using (
    id = (select auth.uid())
    or company_id = (select private.my_company())
    or exists (select 1 from public.reservations r where r.account_id = profiles.id and r.company_id = (select private.my_company()))
  );

drop policy "Passengers read their travelers; staff read all" on public.travelers;
create policy "Passengers read their travelers; staff read their company's" on public.travelers
  for select to authenticated
  using (
    account_id = (select auth.uid())
    or exists (select 1 from public.tickets t where t.traveler_id = travelers.id and t.company_id = (select private.my_company()))
  );

drop policy "Passengers read their ID checks; staff read all" on public.id_verifications;
create policy "Passengers read their ID checks; staff read their company's" on public.id_verifications
  for select to authenticated
  using (
    exists (select 1 from public.travelers t where t.id = traveler_id and t.account_id = (select auth.uid()))
    or exists (select 1 from public.tickets t where t.traveler_id = id_verifications.traveler_id and t.company_id = (select private.my_company()))
  );

drop policy "Passengers read their reservations; staff read all" on public.reservations;
create policy "Passengers read their reservations; staff read their company's" on public.reservations
  for select to authenticated
  using (account_id = (select auth.uid()) or company_id = (select private.my_company()));

drop policy "Passengers read their reservation services; staff read all" on public.reservation_services;
create policy "Own reservation services; staff see their company's" on public.reservation_services
  for select to authenticated
  using (exists (
    select 1 from public.reservations r
    where r.id = reservation_id and (r.account_id = (select auth.uid()) or r.company_id = (select private.my_company()))
  ));

drop policy "Passengers read their tickets; staff read all" on public.tickets;
create policy "Passengers read their tickets; staff read their company's" on public.tickets
  for select to authenticated
  using (
    company_id = (select private.my_company())
    or exists (select 1 from public.reservations r where r.id = reservation_id and r.account_id = (select auth.uid()))
  );

drop policy "Passengers and staff read ID photos" on storage.objects;
create policy "Passengers and their ferry companies read ID photos" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'id-photos'
    and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      or exists (
        select 1 from public.tickets t
        where t.traveler_id::text = (storage.foldername(name))[2] and t.company_id = (select private.my_company())
      )
    )
  );

-- ---------------------------------------------------------------- registration: a company and its first admin in one sign-up
-- Sign-up metadata {"full_name", "phone", "company": {"name", "registration_no", "contact_phone", "address"}}
-- creates the company and makes the new user its admin. Without "company", the user is a passenger.
-- The role is never taken from metadata, and nobody can join an existing company this way.
create or replace function private.handle_new_user() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_company jsonb := new.raw_user_meta_data -> 'company';
  v_company_id uuid;
begin
  if v_company is not null and jsonb_typeof(v_company) = 'object' then
    insert into public.companies (name, registration_no, contact_email, contact_phone, address, created_by)
    values (
      trim(v_company ->> 'name'),
      nullif(trim(v_company ->> 'registration_no'), ''),
      new.email,
      nullif(trim(v_company ->> 'contact_phone'), ''),
      nullif(trim(v_company ->> 'address'), ''),
      new.id
    )
    returning id into v_company_id;
  end if;
  insert into public.profiles (id, full_name, phone, role, company_id)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), ''),
    nullif(trim(new.raw_user_meta_data ->> 'phone'), ''),
    case when v_company_id is null then 'passenger'::public.user_role else 'admin'::public.user_role end,
    v_company_id
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

-- ---------------------------------------------------------------- company admin functions
-- Change a member's role within the admin's own company: staff <-> admin, or "passenger" to remove them.
create or replace function public.admin_set_role(p_user_id uuid, p_role public.user_role) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_company uuid := private.my_company();
begin
  if not private.is_admin() then
    raise exception 'Only admins can change roles' using errcode = '42501';
  end if;
  if not exists (select 1 from public.profiles where id = p_user_id and company_id = v_company) then
    raise exception 'That account is not part of your company';
  end if;
  if p_role <> 'admin'
     and exists (select 1 from public.profiles where id = p_user_id and role = 'admin')
     and (select count(*) from public.profiles where company_id = v_company and role = 'admin') = 1 then
    raise exception 'Your company must keep at least one admin';
  end if;
  update public.profiles
  set role = p_role, company_id = case when p_role = 'passenger' then null else v_company end
  where id = p_user_id;
end;
$$;

-- Suspend or reinstate a passenger who has booked with the admin's company. Reinstating clears the mismatch count.
create or replace function public.admin_set_suspended(p_user_id uuid, p_suspended boolean) returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_admin() then
    raise exception 'Only admins can suspend accounts' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.profiles p where p.id = p_user_id
      and (p.company_id = private.my_company()
           or exists (select 1 from public.reservations r where r.account_id = p.id and r.company_id = private.my_company()))
  ) then
    raise exception 'That account has no bookings with your company';
  end if;
  update public.profiles
  set suspended = p_suspended,
      mismatch_count = case when p_suspended then mismatch_count else 0 end
  where id = p_user_id;
end;
$$;

-- The company's members and the passengers who booked with it, with emails (auth.users is not exposed).
drop function public.account_directory();
create function public.account_directory()
returns table (id uuid, email text, full_name text, phone text, role public.user_role,
               mismatch_count integer, suspended boolean, created_at timestamptz, is_member boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, u.email::text, p.full_name, p.phone, p.role, p.mismatch_count, p.suspended, p.created_at,
         p.company_id is not distinct from private.my_company() as is_member
  from public.profiles p
  join auth.users u on u.id = p.id
  where private.is_staff()
    and (p.company_id = private.my_company()
         or exists (select 1 from public.reservations r where r.account_id = p.id and r.company_id = private.my_company()))
  order by (p.company_id is not distinct from private.my_company()) desc, p.created_at desc;
$$;
revoke all on function public.account_directory() from public, anon;
grant execute on function public.account_directory() to authenticated;

-- ---------------------------------------------------------------- company-aware booking, booth and ID functions

create or replace function private.quote_ticket(p_trip_id uuid, p_class_id uuid, p_traveler_id uuid)
returns table (base_fare integer, fare integer, discount_type_id uuid, discount_code text, age integer, dropped_reason text)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_trip public.trips;
  v_traveler public.travelers;
  v_base integer;
  v_requested public.discount_types;
  v_regular public.discount_types;
  v_age integer;
  v_reason text;
begin
  select * into v_trip from public.trips where id = p_trip_id;
  if not found then raise exception 'No such trip'; end if;
  select * into v_traveler from public.travelers where id = p_traveler_id;
  if not found then raise exception 'No such traveler'; end if;
  select f.price_centavos into v_base from public.fares f where f.route_id = v_trip.route_id and f.class_id = p_class_id;
  if v_base is null then raise exception 'No fare for this class on this route'; end if;

  -- The traveler asks for a fare type by code; the trip's company sets its name and percent.
  select * into v_regular from public.discount_types where code = 'regular' and company_id = v_trip.company_id;
  select * into v_requested from public.discount_types where code = v_traveler.discount_code and company_id = v_trip.company_id;
  if not found then v_requested := v_regular; end if;
  v_age := private.age_on(v_traveler.birth_date, v_trip.departs_at);
  v_reason := private.discount_ineligibility(v_requested, v_traveler.id_status, v_traveler.verified_id_type, v_age);

  base_fare := v_base;
  age := v_age;
  if v_reason is null then
    fare := private.apply_discount(v_base, v_requested.percent);
    discount_type_id := v_requested.id;
    discount_code := v_requested.code;
    dropped_reason := null;
  else
    fare := v_base;
    discount_type_id := v_regular.id;
    discount_code := v_regular.code;
    dropped_reason := v_reason;
  end if;
  return next;
end;
$$;

create or replace function public.cancel_reservation(p_reservation_id uuid) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_res public.reservations;
begin
  select * into v_res from public.reservations where id = p_reservation_id for update;
  if not found or (v_res.account_id is distinct from auth.uid() and v_res.company_id is distinct from private.my_company()) then
    raise exception 'Reservation not found';
  end if;
  if v_res.status <> 'reserved' then
    raise exception 'Only unpaid reservations can be cancelled; ask the booth about issued tickets';
  end if;
  update public.tickets set status = 'cancelled' where reservation_id = v_res.id and status = 'reserved';
  update public.reservations set status = 'cancelled' where id = v_res.id;
end;
$$;

create or replace function public.reservation_qr(p_reservation_id uuid) returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_res public.reservations;
  v_signed text;
begin
  select * into v_res from public.reservations where id = p_reservation_id;
  if not found or (v_res.account_id is distinct from auth.uid() and v_res.company_id is distinct from private.my_company()) then
    raise exception 'Reservation not found';
  end if;
  if v_res.status not in ('reserved', 'issued') then
    raise exception 'This reservation is %', v_res.status;
  end if;
  v_signed := 'BK1.' || private.base64url(convert_to(private.qr_payload(v_res.id)::text, 'UTF8'));
  return v_signed || '.' || private.qr_hmac(v_signed);
end;
$$;

create or replace function public.booth_scan(p_token text) returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_token text := btrim(p_token, E' \t\r\n');
  v_parts text[];
  v_payload jsonb;
  v_res public.reservations;
  v_trip public.trips;
  v_action text;
  v_message text;
begin
  if not private.is_staff() then raise exception 'Staff only' using errcode = '42501'; end if;

  v_parts := string_to_array(v_token, '.');
  if array_length(v_parts, 1) is distinct from 3 or v_parts[1] <> 'BK1'
     or v_parts[2] !~ '^[A-Za-z0-9_-]+$' or v_parts[3] !~ '^[A-Za-z0-9_-]+$' then
    return jsonb_build_object('ok', false, 'reason', 'malformed', 'message', 'This is not a barKode QR code.');
  end if;
  if private.qr_hmac(v_parts[1] || '.' || v_parts[2]) <> v_parts[3] then
    return jsonb_build_object('ok', false, 'reason', 'bad_signature',
      'message', 'Refused: this code was edited or not made by barKode.');
  end if;
  begin
    v_payload := convert_from(private.base64url_decode(v_parts[2]), 'UTF8')::jsonb;
  exception when others then
    return jsonb_build_object('ok', false, 'reason', 'malformed', 'message', 'The code could not be read.');
  end;

  select * into v_res from public.reservations where id = (v_payload ->> 'r')::uuid;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'not_found', 'message', 'Reservation not found.');
  end if;
  if v_res.company_id is distinct from private.my_company() then
    return jsonb_build_object('ok', false, 'reason', 'other_company',
      'message', 'Refused: this ticket is for another ferry company.');
  end if;
  select * into v_trip from public.trips where id = v_res.trip_id;

  if v_res.status = 'reserved' and v_res.expires_at > now() then
    v_action := 'issue';
    v_message := 'Valid reservation: take payment and issue the tickets.';
  elsif v_res.status = 'issued'
        and exists (select 1 from public.tickets where reservation_id = v_res.id and status = 'issued') then
    v_action := 'board';
    v_message := 'Tickets issued: board the passengers.';
  else
    v_action := null;
    v_message := case
      when v_res.status = 'cancelled' then 'Refused: this reservation was cancelled.'
      when v_res.status = 'expired' or (v_res.status = 'reserved' and v_res.expires_at <= now())
        then 'Refused: this reservation expired unpaid.'
      when v_res.status = 'completed' then 'Refused: this trip is already completed.'
      else 'Refused: these tickets were already used for boarding.'
    end;
  end if;
  if v_action is not null and v_trip.status in ('departed', 'arrived', 'cancelled') then
    v_action := null;
    v_message := format('Refused: the trip is %s.', v_trip.status);
  end if;

  return jsonb_build_object(
    'ok', v_action is not null,
    'reason', case when v_action is null then 'not_usable' end,
    'message', v_message,
    'action', v_action,
    -- Details come from the current database rows; the signed payload proves the code is genuine.
    'payload', v_payload,
    'reservation', jsonb_build_object('id', v_res.id, 'status', v_res.status, 'source', v_res.source,
      'total', v_res.total_centavos, 'trip_id', v_res.trip_id, 'departs_at', v_trip.departs_at,
      'trip_status', v_trip.status,
      'payload_total_matches', (v_payload ->> 'T')::integer = v_res.total_centavos),
    'tickets', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', tk.id, 'full_name', tk.full_name, 'address', tk.address, 'age', tk.age,
        'contact_number', tk.contact_number, 'class', c.name, 'discount', d.name, 'discount_code', d.code,
        'fare', tk.fare_centavos, 'status', tk.status, 'traveler_id', tk.traveler_id,
        'id_status', tr.id_status, 'verified_id_type', tr.verified_id_type,
        'id_photo_path', (select v.id_photo_path from public.id_verifications v
                          where v.traveler_id = tk.traveler_id order by v.created_at desc limit 1)
      ) order by tk.created_at, tk.id), '[]')
      from public.tickets tk
      join public.accommodation_classes c on c.id = tk.class_id
      join public.discount_types d on d.id = tk.discount_type_id
      left join public.travelers tr on tr.id = tk.traveler_id
      where tk.reservation_id = v_res.id and tk.status <> 'cancelled'),
    'services', (
      select coalesce(jsonb_agg(jsonb_build_object('name', s.name, 'quantity', s.quantity,
        'plate_number', s.plate_number, 'price', s.price_centavos) order by s.created_at), '[]')
      from public.reservation_services s where s.reservation_id = v_res.id)
  );
end;
$$;

create or replace function public.issue_reservation(p_reservation_id uuid) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_res public.reservations;
begin
  if not private.is_staff() then raise exception 'Staff only' using errcode = '42501'; end if;
  select * into v_res from public.reservations where id = p_reservation_id for update;
  if not found or v_res.company_id is distinct from private.my_company() then
    raise exception 'Reservation not found';
  end if;
  if v_res.status <> 'reserved' or v_res.expires_at <= now() then
    raise exception 'This reservation can''t be issued (it is %)', v_res.status;
  end if;
  update public.tickets set status = 'issued', issued_by = auth.uid(), issued_at = now()
  where reservation_id = v_res.id and status = 'reserved';
  update public.reservations set status = 'issued' where id = v_res.id;
end;
$$;

create or replace function public.board_reservation(p_reservation_id uuid) returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_res public.reservations;
  v_trip public.trips;
  v_count integer;
begin
  if not private.is_staff() then raise exception 'Staff only' using errcode = '42501'; end if;
  select * into v_res from public.reservations where id = p_reservation_id for update;
  if not found or v_res.company_id is distinct from private.my_company() then
    raise exception 'Reservation not found';
  end if;
  select * into v_trip from public.trips where id = v_res.trip_id;
  if v_trip.status in ('departed', 'arrived', 'cancelled') then
    raise exception 'The trip is %', v_trip.status;
  end if;
  update public.tickets set status = 'boarded', boarded_by = auth.uid(), boarded_at = now()
  where reservation_id = v_res.id and status = 'issued';
  get diagnostics v_count = row_count;
  if v_count = 0 then raise exception 'No issued tickets to board on this reservation'; end if;
  return v_count;
end;
$$;

create or replace function public.create_walk_in(p_trip_id uuid, p_passengers jsonb, p_services jsonb default '[]')
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_trip public.trips;
  v_res_id uuid;
  v_p jsonb;
  v_base integer;
  v_disc public.discount_types;
  v_regular public.discount_types;
  v_age integer;
  v_fare integer;
  v_total integer := 0;
begin
  if not private.is_staff() then raise exception 'Staff only' using errcode = '42501'; end if;
  select * into v_trip from public.trips where id = p_trip_id for update;
  if not found or v_trip.company_id is distinct from private.my_company() then raise exception 'No such trip'; end if;
  if v_trip.status not in ('scheduled', 'boarding') then raise exception 'The trip is %', v_trip.status; end if;
  perform private.check_reservation_input(v_trip, p_passengers, p_services);
  select * into v_regular from public.discount_types where code = 'regular' and company_id = v_trip.company_id;

  insert into public.reservations (trip_id, source, status, created_by)
  values (p_trip_id, 'walk_in', 'issued', v_uid)
  returning id into v_res_id;

  for v_p in select * from jsonb_array_elements(p_passengers) loop
    if coalesce(trim(v_p ->> 'full_name'), '') = '' then raise exception 'Enter each passenger''s name'; end if;
    v_age := (v_p ->> 'age')::integer;
    if v_age is null or v_age not between 0 and 130 then raise exception 'Enter each passenger''s age'; end if;
    select f.price_centavos into v_base from public.fares f
    where f.route_id = v_trip.route_id and f.class_id = (v_p ->> 'class_id')::uuid;
    if v_base is null then raise exception 'No fare for that class on this route'; end if;
    select * into v_disc from public.discount_types
    where id = coalesce((v_p ->> 'discount_type_id')::uuid, v_regular.id) and company_id = v_trip.company_id;
    if not found then raise exception 'Unknown discount'; end if;
    if v_disc.min_age is not null and v_age < v_disc.min_age then
      raise exception '% must be at least % for the % fare', v_p ->> 'full_name', v_disc.min_age, v_disc.name;
    end if;
    v_fare := private.apply_discount(v_base, v_disc.percent);
    begin
      insert into public.tickets (trip_id, reservation_id, full_name, address, age, contact_number, class_id,
                                  discount_type_id, fare_centavos, status, entered_by, issued_by, issued_at)
      values (p_trip_id, v_res_id, trim(v_p ->> 'full_name'), coalesce(trim(v_p ->> 'address'), ''), v_age,
              nullif(trim(v_p ->> 'contact_number'), ''), (v_p ->> 'class_id')::uuid, v_disc.id, v_fare,
              'issued', v_uid, v_uid, now());
    exception when check_violation then
      raise exception 'Not enough seats left in that class' using errcode = 'P0001';
    end;
    v_total := v_total + v_fare;
  end loop;

  v_total := v_total + private.add_reservation_services(v_res_id, p_services);
  update public.reservations set total_centavos = v_total where id = v_res_id;
  return v_res_id;
end;
$$;

create or replace function private.enforce_discount(p_traveler_id uuid) returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tr public.travelers;
  v_disc public.discount_types;
  v_reason text;
begin
  select * into v_tr from public.travelers where id = p_traveler_id;
  -- Eligibility rules are the same for every company, so any company's row for the code will do.
  select * into v_disc from public.discount_types where code = v_tr.discount_code order by company_id limit 1;
  if not found or v_disc.code = 'regular' then return null; end if;
  v_reason := private.discount_ineligibility(v_disc, v_tr.id_status, v_tr.verified_id_type,
                                             private.age_on(v_tr.birth_date, now()));
  if v_reason is not null then
    perform set_config('barkode.system_update', 'on', true);
    update public.travelers set discount_code = 'regular' where id = p_traveler_id;
    perform set_config('barkode.system_update', '', true);
    return format('%s fare removed: %s', v_disc.name, v_reason);
  end if;
  return null;
end;
$$;

create or replace function public.review_id(p_verification_id uuid, p_approve boolean) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_v public.id_verifications;
  v_note text;
begin
  if not private.is_staff() then raise exception 'Staff only' using errcode = '42501'; end if;
  select * into v_v from public.id_verifications where id = p_verification_id for update;
  if not found or v_v.result <> 'needs_review'
     or not exists (select 1 from public.tickets t where t.traveler_id = v_v.traveler_id and t.company_id = private.my_company()) then
    raise exception 'Nothing to review';
  end if;
  perform set_config('barkode.system_update', 'on', true);
  if p_approve then
    update public.travelers set id_status = 'verified', verified_id_type = v_v.id_type where id = v_v.traveler_id;
    v_note := private.enforce_discount(v_v.traveler_id);
    update public.id_verifications
    set result = 'verified', method = 'staff_review', reviewed_by = auth.uid(), verified_at = now(),
        reason = coalesce(v_note, 'Approved by staff')
    where id = v_v.id;
  else
    update public.id_verifications
    set result = 'rejected', method = 'staff_review', reviewed_by = auth.uid(),
        reason = 'Rejected by staff: upload a clearer photo of a valid ID'
    where id = v_v.id;
  end if;
  perform set_config('barkode.system_update', '', true);
end;
$$;

-- ---------------------------------------------------------------- counter and analytics, per company
-- The counter filters by company as well as port, since several companies can sail from one port.
create or replace view public.counter_board
with (security_invoker = true)
as
select
  t.id as trip_id,
  r.origin_port_id,
  t.departs_at,
  coalesce(sum(c.capacity - c.taken), 0)::integer as seats_left,
  to_char(t.departs_at at time zone 'Asia/Manila', 'HH24:MI') as departs_local,
  t.company_id
from public.trips t
join public.routes r on r.id = t.route_id
left join public.trip_seat_counts c on c.trip_id = t.id
where t.status in ('scheduled', 'boarding') and t.departs_at > now() - interval '10 minutes'
group by t.id, r.origin_port_id, t.departs_at;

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
  coalesce(sum(tk.fare_centavos) filter (where tk.status in ('issued', 'boarded', 'no_show')), 0)::bigint as fare_revenue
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
where res.status in ('issued', 'completed') and res.company_id = (select private.my_company())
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
where tk.status in ('issued', 'boarded', 'no_show') and tk.company_id = (select private.my_company())
group by 1, 2, 3;

alter publication supabase_realtime add table public.companies;
