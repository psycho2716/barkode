-- A shipping line can have several branches. Each has a place and the routes it handles; the app shows a
-- passenger only the sailings handled by a branch in their own city or municipality.

create table public.company_branches (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  name text not null check (length(trim(name)) between 2 and 120),
  province_code text not null check (province_code ~ '^\d{10}$'),
  province text not null check (length(trim(province)) > 0),
  municipality_code text not null check (municipality_code ~ '^\d{10}$'),
  municipality text not null check (length(trim(municipality)) > 0),
  zip_code text not null check (zip_code ~ '^\d{4}$'),
  address text,
  phone text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, name)
);
create index company_branches_place_idx on public.company_branches (municipality_code, province_code);
create trigger company_branches_set_updated_at before update on public.company_branches
  for each row execute function public.set_updated_at();

create table public.branch_routes (
  branch_id uuid not null references public.company_branches (id) on delete cascade,
  route_id uuid not null references public.routes (id) on delete cascade,
  primary key (branch_id, route_id)
);
create index branch_routes_route_id_idx on public.branch_routes (route_id);

alter table public.company_branches enable row level security;
alter table public.branch_routes enable row level security;
revoke all on public.company_branches, public.branch_routes from anon, authenticated;
grant select on public.company_branches, public.branch_routes to anon, authenticated;
grant insert, update, delete on public.company_branches, public.branch_routes to authenticated;

create policy "Anyone reads active branches; a company reads all of its own" on public.company_branches
  for select to anon, authenticated using (active or company_id = (select private.my_company()));
create policy "Admins add their branches" on public.company_branches
  for insert to authenticated with check ((select private.is_admin()) and company_id = (select private.my_company()));
create policy "Admins change their branches" on public.company_branches
  for update to authenticated using ((select private.is_admin()) and company_id = (select private.my_company()))
  with check ((select private.is_admin()) and company_id = (select private.my_company()));
create policy "Admins remove their branches" on public.company_branches
  for delete to authenticated using ((select private.is_admin()) and company_id = (select private.my_company()));

create policy "Anyone reads branch routes" on public.branch_routes for select to anon, authenticated using (true);
-- Both the branch and the route must belong to the admin's company.
create policy "Admins link their routes to their branches" on public.branch_routes
  for insert to authenticated with check (
    (select private.is_admin())
    and exists (select 1 from public.company_branches b where b.id = branch_id and b.company_id = (select private.my_company()))
    and exists (select 1 from public.routes r where r.id = route_id and r.company_id = (select private.my_company())));
create policy "Admins unlink their branches' routes" on public.branch_routes
  for delete to authenticated using (
    (select private.is_admin())
    and exists (select 1 from public.company_branches b where b.id = branch_id and b.company_id = (select private.my_company())));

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

    -- The first branch, when the registration gave a location.
    if v_company ->> 'province_code' ~ '^\d{10}$' and v_company ->> 'municipality_code' ~ '^\d{10}$'
       and v_company ->> 'zip_code' ~ '^\d{4}$' then
      insert into public.company_branches (company_id, name, province_code, province, municipality_code, municipality,
                                           zip_code, address, phone)
      values (v_company_id, 'Main office', v_company ->> 'province_code', trim(v_company ->> 'province'),
              v_company ->> 'municipality_code', trim(v_company ->> 'municipality'), v_company ->> 'zip_code',
              nullif(trim(v_company ->> 'address'), ''), nullif(trim(v_company ->> 'contact_phone'), ''));
    end if;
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
