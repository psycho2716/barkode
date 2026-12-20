-- Phase 2: accounts, roles and Row Level Security.
-- Roles live in public.profiles.role (passenger, staff, admin). Policies call helpers in the private
-- schema, which the Data API does not expose.

-- ---------------------------------------------------------------- role helpers
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to anon, authenticated, service_role;

create function private.is_staff() returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select p.role in ('staff', 'admin') from public.profiles p where p.id = (select auth.uid())),
    false
  );
$$;

create function private.is_admin() returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select p.role = 'admin' from public.profiles p where p.id = (select auth.uid())),
    false
  );
$$;

revoke all on function private.is_staff(), private.is_admin() from public;
grant execute on function private.is_staff(), private.is_admin() to anon, authenticated, service_role;

-- ---------------------------------------------------------------- profile on sign-up
-- Every new auth user gets a passenger profile. The role is never taken from sign-up metadata.
create function private.handle_new_user() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, phone)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), ''),
    nullif(trim(new.raw_user_meta_data ->> 'phone'), '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;
revoke all on function private.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- ---------------------------------------------------------------- reference data: admins write
grant insert, update, delete on
  public.ports, public.routes, public.vessels, public.accommodation_classes, public.vessel_seats,
  public.fares, public.discount_types, public.service_rates, public.trips
to authenticated;

do $$
declare
  t text;
begin
  foreach t in array array[
    'ports', 'routes', 'vessels', 'accommodation_classes', 'vessel_seats',
    'fares', 'discount_types', 'service_rates', 'trips'
  ] loop
    execute format(
      'create policy "Admins can insert %1$s" on public.%1$I for insert to authenticated with check ((select private.is_admin()))', t);
    execute format(
      'create policy "Admins can update %1$s" on public.%1$I for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()))', t);
    execute format(
      'create policy "Admins can delete %1$s" on public.%1$I for delete to authenticated using ((select private.is_admin()))', t);
  end loop;
end;
$$;

-- The discount codes are referenced by the fare rules; admins change names and percents, not codes.
create function private.protect_discount_code() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    if old.code = 'regular' then raise exception 'The regular fare cannot be deleted'; end if;
    return old;
  end if;
  if new.code <> old.code then raise exception 'Discount codes cannot be changed'; end if;
  return new;
end;
$$;
revoke all on function private.protect_discount_code() from public, anon, authenticated;
create trigger discount_types_protect_code
  before update or delete on public.discount_types
  for each row execute function private.protect_discount_code();

-- ---------------------------------------------------------------- profiles
create policy "Users read their own profile; staff read all" on public.profiles
  for select to authenticated
  using (id = (select auth.uid()) or (select private.is_staff()));
create policy "Users update their own profile" on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));
-- Only these columns: role, suspension and mismatch count change through admin functions.
grant update (full_name, phone) on public.profiles to authenticated;

-- ---------------------------------------------------------------- travelers
create policy "Passengers read their travelers; staff read all" on public.travelers
  for select to authenticated
  using (account_id = (select auth.uid()) or (select private.is_staff()));
create policy "Passengers add their travelers" on public.travelers
  for insert to authenticated
  with check (account_id = (select auth.uid()));
create policy "Passengers edit their travelers" on public.travelers
  for update to authenticated
  using (account_id = (select auth.uid()))
  with check (account_id = (select auth.uid()));
create policy "Passengers remove their travelers" on public.travelers
  for delete to authenticated
  using (account_id = (select auth.uid()));
-- id_status and verified_id_type change only through the ID check functions.
grant insert (account_id, is_account_holder, full_name, address, birth_date, contact_number, discount_type_id)
  on public.travelers to authenticated;
grant update (full_name, address, birth_date, contact_number, discount_type_id) on public.travelers to authenticated;
grant delete on public.travelers to authenticated;

-- A passenger changing a name or birth date sends the traveler back to pending (regular fare) until a
-- fresh ID photo matches. The ID check functions set barkode.system_update to skip this.
create function private.travelers_reset_verification() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if coalesce(current_setting('barkode.system_update', true), '') <> 'on'
     and (new.full_name is distinct from old.full_name or new.birth_date is distinct from old.birth_date) then
    new.id_status := 'pending';
    new.verified_id_type := null;
  end if;
  return new;
end;
$$;
revoke all on function private.travelers_reset_verification() from public, anon, authenticated;
create trigger travelers_reset_verification
  before update on public.travelers
  for each row execute function private.travelers_reset_verification();

-- ---------------------------------------------------------------- ID checks, reservations, tickets
create policy "Passengers read their ID checks; staff read all" on public.id_verifications
  for select to authenticated
  using (
    (select private.is_staff())
    or exists (select 1 from public.travelers t where t.id = traveler_id and t.account_id = (select auth.uid()))
  );

create policy "Passengers read their reservations; staff read all" on public.reservations
  for select to authenticated
  using (account_id = (select auth.uid()) or (select private.is_staff()));

create policy "Passengers read their reservation services; staff read all" on public.reservation_services
  for select to authenticated
  using (
    (select private.is_staff())
    or exists (select 1 from public.reservations r where r.id = reservation_id and r.account_id = (select auth.uid()))
  );

create policy "Passengers read their tickets; staff read all" on public.tickets
  for select to authenticated
  using (
    (select private.is_staff())
    or exists (select 1 from public.reservations r where r.id = reservation_id and r.account_id = (select auth.uid()))
  );
-- Writes to reservations, services, tickets and ID checks go through security-definer functions only.

-- ---------------------------------------------------------------- ID photo storage
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('id-photos', 'id-photos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Objects are stored as <account id>/<traveler id>/<file>. Staff read them through short-lived signed links.
create policy "Passengers upload their ID photos" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'id-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Passengers and staff read ID photos" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'id-photos'
    and ((storage.foldername(name))[1] = (select auth.uid())::text or (select private.is_staff()))
  );
create policy "Passengers delete their ID photos" on storage.objects
  for delete to authenticated
  using (bucket_id = 'id-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- ---------------------------------------------------------------- admin functions
-- Give an existing account a role. Refuses to remove the last admin.
create function public.admin_set_role(p_user_id uuid, p_role public.user_role) returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_admin() then
    raise exception 'Only admins can change roles' using errcode = '42501';
  end if;
  if p_role <> 'admin'
     and exists (select 1 from public.profiles where id = p_user_id and role = 'admin')
     and (select count(*) from public.profiles where role = 'admin') = 1 then
    raise exception 'There must be at least one admin';
  end if;
  update public.profiles set role = p_role where id = p_user_id;
  if not found then raise exception 'No such account'; end if;
end;
$$;

-- Suspend or reinstate an account. Reinstating clears the mismatch count.
create function public.admin_set_suspended(p_user_id uuid, p_suspended boolean) returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_admin() then
    raise exception 'Only admins can suspend accounts' using errcode = '42501';
  end if;
  update public.profiles
  set suspended = p_suspended,
      mismatch_count = case when p_suspended then mismatch_count else 0 end
  where id = p_user_id;
  if not found then raise exception 'No such account'; end if;
end;
$$;

-- Email addresses live in auth.users, which the Data API cannot read; staff screens need them.
create function public.account_directory()
returns table (id uuid, email text, full_name text, phone text, role public.user_role,
               mismatch_count integer, suspended boolean, created_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, u.email::text, p.full_name, p.phone, p.role, p.mismatch_count, p.suspended, p.created_at
  from public.profiles p
  join auth.users u on u.id = p.id
  where private.is_staff()
  order by p.created_at desc;
$$;

revoke all on function public.admin_set_role(uuid, public.user_role) from public, anon;
revoke all on function public.admin_set_suspended(uuid, boolean) from public, anon;
revoke all on function public.account_directory() from public, anon;
grant execute on function public.admin_set_role(uuid, public.user_role) to authenticated;
grant execute on function public.admin_set_suspended(uuid, boolean) to authenticated;
grant execute on function public.account_directory() to authenticated;

-- Trigger functions from Phase 1 sit in public; keep them out of the API.
revoke all on function public.set_updated_at() from public;
