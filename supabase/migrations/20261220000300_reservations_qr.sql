-- Phase 3: fares, reservations, signed QR codes and scheduled maintenance.
-- The fare rules here are the authoritative copy (they run inside the booking transaction and can't be
-- bypassed by a client); packages/shared/src/fares.ts mirrors them for previews and both are tested
-- against the same cases.

create extension if not exists pg_cron;

-- ---------------------------------------------------------------- rules
-- Age in whole years on the Manila calendar day of the departure.
create function private.age_on(p_birth date, p_at timestamptz) returns integer
language sql
immutable
set search_path = ''
as $$
  select extract(year from age((p_at at time zone 'Asia/Manila')::date, p_birth))::integer;
$$;

-- Base fare less the discount percent, rounded half up to the centavo (integer arithmetic, as in TS).
create function private.apply_discount(p_base integer, p_percent numeric) returns integer
language sql
immutable
set search_path = ''
as $$
  select ((p_base::bigint * (10000 - round(p_percent * 100)::bigint) + 5000) / 10000)::integer;
$$;

-- Why a discount does not apply, or null when it does. Mirrors discountIneligibility() in TS.
create function private.discount_ineligibility(
  p_discount public.discount_types, p_id_status public.id_status, p_verified_id_type public.id_type, p_age integer
) returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when p_discount.percent = 0 then null
    when p_discount.requires_id and (p_id_status = 'pending' or p_verified_id_type is null) then 'ID not verified yet'
    when p_discount.min_age is not null and p_age < p_discount.min_age
      then format('Must be at least %s on the day of the trip', p_discount.min_age)
    when p_discount.required_id_type is not null and p_verified_id_type is distinct from p_discount.required_id_type
      then format('Needs a verified %s', replace(p_discount.required_id_type::text, '_', ' '))
    else null
  end;
$$;

-- Fare for one traveler on one trip and class: the requested discount when eligible, else regular.
create function private.quote_ticket(p_trip_id uuid, p_class_id uuid, p_traveler_id uuid)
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

  select * into v_regular from public.discount_types where code = 'regular';
  select * into v_requested from public.discount_types where id = coalesce(v_traveler.discount_type_id, v_regular.id);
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
revoke all on function private.quote_ticket(uuid, uuid, uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------- reservation input checks
create function private.check_reservation_input(p_trip public.trips, p_passengers jsonb, p_services jsonb)
returns void
language plpgsql
stable
set search_path = ''
as $$
declare
  v_svc jsonb;
  v_rate public.service_rates;
begin
  if jsonb_typeof(p_passengers) <> 'array' or jsonb_array_length(p_passengers) not between 1 and 10 then
    raise exception 'A reservation has 1 to 10 passengers';
  end if;
  if jsonb_typeof(coalesce(p_services, '[]')) <> 'array' or jsonb_array_length(coalesce(p_services, '[]')) > 10 then
    raise exception 'At most 10 service lines';
  end if;
  for v_svc in select * from jsonb_array_elements(coalesce(p_services, '[]')) loop
    select * into v_rate from public.service_rates where id = (v_svc ->> 'service_rate_id')::uuid;
    if not found or not v_rate.active or v_rate.route_id <> p_trip.route_id then
      raise exception 'That service is not offered on this route';
    end if;
    if coalesce((v_svc ->> 'quantity')::integer, 1) not between 1 and 20 then
      raise exception 'Service quantity must be 1 to 20';
    end if;
    if v_rate.needs_plate_number and coalesce(trim(v_svc ->> 'plate_number'), '') = '' then
      raise exception '% needs a plate number', v_rate.name;
    end if;
  end loop;
end;
$$;
revoke all on function private.check_reservation_input(public.trips, jsonb, jsonb) from public, anon, authenticated;

-- Insert service lines (name and price copied) and return their total.
create function private.add_reservation_services(p_reservation_id uuid, p_services jsonb) returns integer
language plpgsql
set search_path = ''
as $$
declare
  v_total integer := 0;
  v_svc jsonb;
  v_rate public.service_rates;
  v_qty integer;
begin
  for v_svc in select * from jsonb_array_elements(coalesce(p_services, '[]')) loop
    select * into v_rate from public.service_rates where id = (v_svc ->> 'service_rate_id')::uuid;
    v_qty := coalesce((v_svc ->> 'quantity')::integer, 1);
    insert into public.reservation_services (reservation_id, service_rate_id, name, quantity, plate_number, price_centavos)
    values (p_reservation_id, v_rate.id, v_rate.name, v_qty,
            nullif(upper(trim(v_svc ->> 'plate_number')), ''), v_rate.price_centavos);
    v_total := v_total + v_rate.price_centavos * v_qty;
  end loop;
  return v_total;
end;
$$;
revoke all on function private.add_reservation_services(uuid, jsonb) from public, anon, authenticated;

create function private.recompute_reservation_total(p_reservation_id uuid) returns void
language sql
set search_path = ''
as $$
  update public.reservations r
  set total_centavos =
    coalesce((select sum(t.fare_centavos) from public.tickets t
              where t.reservation_id = r.id and t.status <> 'cancelled'), 0)
    + coalesce((select sum(s.price_centavos * s.quantity) from public.reservation_services s
                where s.reservation_id = r.id), 0)
  where r.id = p_reservation_id;
$$;
revoke all on function private.recompute_reservation_total(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------- quote (preview, no writes)
-- p_passengers: [{"traveler_id": uuid, "class_id": uuid}], p_services: [{"service_rate_id", "quantity", "plate_number"}]
create function public.quote_reservation(p_trip_id uuid, p_passengers jsonb, p_services jsonb default '[]')
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_trip public.trips;
  v_p jsonb;
  v_q record;
  v_lines jsonb := '[]';
  v_svc_lines jsonb := '[]';
  v_svc jsonb;
  v_rate public.service_rates;
  v_total integer := 0;
begin
  if v_uid is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into v_trip from public.trips where id = p_trip_id;
  if not found then raise exception 'No such trip'; end if;
  perform private.check_reservation_input(v_trip, p_passengers, p_services);
  for v_p in select * from jsonb_array_elements(p_passengers) loop
    if not exists (select 1 from public.travelers where id = (v_p ->> 'traveler_id')::uuid and account_id = v_uid) then
      raise exception 'Traveler not found';
    end if;
    select * into v_q from private.quote_ticket(p_trip_id, (v_p ->> 'class_id')::uuid, (v_p ->> 'traveler_id')::uuid);
    v_lines := v_lines || jsonb_build_object(
      'traveler_id', v_p ->> 'traveler_id', 'class_id', v_p ->> 'class_id', 'base_fare', v_q.base_fare,
      'fare', v_q.fare, 'discount_code', v_q.discount_code, 'age', v_q.age, 'dropped_reason', v_q.dropped_reason);
    v_total := v_total + v_q.fare;
  end loop;
  for v_svc in select * from jsonb_array_elements(coalesce(p_services, '[]')) loop
    select * into v_rate from public.service_rates where id = (v_svc ->> 'service_rate_id')::uuid;
    v_svc_lines := v_svc_lines || jsonb_build_object('service_rate_id', v_rate.id, 'name', v_rate.name,
      'quantity', coalesce((v_svc ->> 'quantity')::integer, 1), 'price', v_rate.price_centavos);
    v_total := v_total + v_rate.price_centavos * coalesce((v_svc ->> 'quantity')::integer, 1);
  end loop;
  return jsonb_build_object('passengers', v_lines, 'services', v_svc_lines, 'total', v_total);
end;
$$;

-- ---------------------------------------------------------------- create reservation (app)
-- Locks the trip row so concurrent bookings queue; the seat-count check makes overbooking impossible.
create function public.create_reservation(p_trip_id uuid, p_passengers jsonb, p_services jsonb default '[]')
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_profile public.profiles;
  v_trip public.trips;
  v_res_id uuid;
  v_p jsonb;
  v_traveler public.travelers;
  v_q record;
  v_seen uuid[] := '{}';
  v_total integer := 0;
begin
  if v_uid is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into v_profile from public.profiles where id = v_uid;
  if v_profile.suspended then
    raise exception 'Your account is suspended from reserving until an admin reviews it' using errcode = '42501';
  end if;

  select * into v_trip from public.trips where id = p_trip_id for update;
  if not found then raise exception 'No such trip'; end if;
  if v_trip.status <> 'scheduled' or v_trip.departs_at <= now() + interval '30 minutes' then
    raise exception 'This trip is no longer open for reservations';
  end if;
  perform private.check_reservation_input(v_trip, p_passengers, p_services);

  insert into public.reservations (account_id, trip_id, source, created_by, expires_at)
  values (v_uid, p_trip_id, 'app', v_uid, v_trip.departs_at - interval '30 minutes')
  returning id into v_res_id;

  for v_p in select * from jsonb_array_elements(p_passengers) loop
    select * into v_traveler from public.travelers
    where id = (v_p ->> 'traveler_id')::uuid and account_id = v_uid;
    if not found then raise exception 'Traveler not found'; end if;
    if v_traveler.id = any (v_seen) then raise exception 'A traveler can only be added once'; end if;
    v_seen := v_seen || v_traveler.id;
    select * into v_q from private.quote_ticket(p_trip_id, (v_p ->> 'class_id')::uuid, v_traveler.id);
    begin
      insert into public.tickets (trip_id, reservation_id, traveler_id, full_name, address, age, contact_number,
                                  class_id, discount_type_id, fare_centavos, entered_by)
      values (p_trip_id, v_res_id, v_traveler.id, v_traveler.full_name, v_traveler.address, v_q.age,
              v_traveler.contact_number, (v_p ->> 'class_id')::uuid, v_q.discount_type_id, v_q.fare, v_uid);
    exception when check_violation then
      raise exception 'Not enough seats left in that class' using errcode = 'P0001';
    end;
    v_total := v_total + v_q.fare;
  end loop;

  v_total := v_total + private.add_reservation_services(v_res_id, p_services);
  update public.reservations set total_centavos = v_total where id = v_res_id;
  return v_res_id;
end;
$$;

-- ---------------------------------------------------------------- cancel (passenger)
create function public.cancel_reservation(p_reservation_id uuid) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_res public.reservations;
begin
  select * into v_res from public.reservations where id = p_reservation_id for update;
  if not found or (v_res.account_id is distinct from auth.uid() and not private.is_staff()) then
    raise exception 'Reservation not found';
  end if;
  if v_res.status <> 'reserved' then
    raise exception 'Only unpaid reservations can be cancelled; ask the booth about issued tickets';
  end if;
  update public.tickets set status = 'cancelled' where reservation_id = v_res.id and status = 'reserved';
  update public.reservations set status = 'cancelled' where id = v_res.id;
end;
$$;

-- ---------------------------------------------------------------- traveler changes flow to upcoming tickets
-- Unpaid tickets on future trips follow the traveler's current details and fare; the QR code is built from
-- the tickets, so it changes too. Issued (paid) tickets are left alone.
create function private.refresh_traveler_tickets(p_traveler_id uuid) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_t record;
  v_q record;
  v_res uuid[] := '{}';
  v_r uuid;
begin
  for v_t in
    select tk.id, tk.trip_id, tk.class_id, tk.reservation_id, tr.full_name, tr.address, tr.contact_number
    from public.tickets tk
    join public.trips t on t.id = tk.trip_id
    join public.travelers tr on tr.id = tk.traveler_id
    where tk.traveler_id = p_traveler_id and tk.status = 'reserved' and t.departs_at > now()
  loop
    select * into v_q from private.quote_ticket(v_t.trip_id, v_t.class_id, p_traveler_id);
    update public.tickets
    set full_name = v_t.full_name, address = v_t.address, contact_number = v_t.contact_number,
        age = v_q.age, discount_type_id = v_q.discount_type_id, fare_centavos = v_q.fare
    where id = v_t.id;
    v_res := v_res || v_t.reservation_id;
  end loop;
  foreach v_r in array v_res loop
    perform private.recompute_reservation_total(v_r);
  end loop;
end;
$$;
revoke all on function private.refresh_traveler_tickets(uuid) from public, anon, authenticated;

create function private.travelers_refresh_tickets() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.refresh_traveler_tickets(new.id);
  return null;
end;
$$;
revoke all on function private.travelers_refresh_tickets() from public, anon, authenticated;
create trigger travelers_refresh_tickets
  after update on public.travelers
  for each row execute function private.travelers_refresh_tickets();

-- ---------------------------------------------------------------- signed QR codes
-- The HMAC key is generated inside the database and kept in Supabase Vault: it is never shown, sent or
-- stored anywhere else. Token format matches packages/shared/src/qr.ts: BK1.<base64url JSON>.<base64url HMAC>.
do $$
begin
  if not exists (select 1 from vault.secrets where name = 'qr_signing_key') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(48), 'base64'), 'qr_signing_key',
                                'HMAC-SHA256 key for reservation QR codes');
  end if;
end;
$$;

create function private.base64url(p_bytes bytea) returns text
language sql
immutable
set search_path = ''
as $$
  select rtrim(translate(encode(p_bytes, 'base64'), E'+/\n', '-_'), '=');
$$;

create function private.base64url_decode(p_text text) returns bytea
language sql
immutable
set search_path = ''
as $$
  select decode(rpad(translate(p_text, '-_', '+/'), ((length(p_text) + 3) / 4) * 4, '='), 'base64');
$$;

create function private.qr_hmac(p_signed_part text) returns text
language sql
stable
security definer
set search_path = ''
as $$
  select private.base64url(extensions.hmac(convert_to(p_signed_part, 'UTF8'),
    convert_to((select decrypted_secret from vault.decrypted_secrets where name = 'qr_signing_key'), 'UTF8'),
    'sha256'));
$$;
revoke all on function private.qr_hmac(text) from public, anon, authenticated;
revoke all on function private.base64url(bytea), private.base64url_decode(text) from public, anon;

-- The QR payload: everything the booth needs, built from the current tickets and services.
create function private.qr_payload(p_reservation_id uuid) returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'v', 1,
    'r', r.id,
    't', r.trip_id,
    'd', to_char(t.departs_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
    'p', (select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
            'n', tk.full_name, 'a', tk.address, 'g', tk.age, 'c', tk.contact_number,
            'k', c.name, 'x', d.code, 'f', tk.fare_centavos)) order by tk.created_at, tk.id), '[]')
          from public.tickets tk
          join public.accommodation_classes c on c.id = tk.class_id
          join public.discount_types d on d.id = tk.discount_type_id
          where tk.reservation_id = r.id and tk.status <> 'cancelled'),
    's', (select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
            'n', s.name, 'q', s.quantity, 'pl', s.plate_number, 'f', s.price_centavos)) order by s.created_at, s.id), '[]')
          from public.reservation_services s where s.reservation_id = r.id),
    'T', r.total_centavos,
    'i', extract(epoch from now())::bigint
  )
  from public.reservations r
  join public.trips t on t.id = r.trip_id
  where r.id = p_reservation_id;
$$;
revoke all on function private.qr_payload(uuid) from public, anon, authenticated;

-- The signed token for a reservation the caller owns. Shown in the app only after sign-in.
create function public.reservation_qr(p_reservation_id uuid) returns text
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
  if not found or (v_res.account_id is distinct from auth.uid() and not private.is_staff()) then
    raise exception 'Reservation not found';
  end if;
  if v_res.status not in ('reserved', 'issued') then
    raise exception 'This reservation is %', v_res.status;
  end if;
  v_signed := 'BK1.' || private.base64url(convert_to(private.qr_payload(v_res.id)::text, 'UTF8'));
  return v_signed || '.' || private.qr_hmac(v_signed);
end;
$$;

-- ---------------------------------------------------------------- scheduled maintenance
-- Every 5 minutes: open boarding an hour before departure, expire unpaid reservations, close departed
-- trips (issued but not boarded tickets become no-shows) and complete trips that have arrived.
create function private.run_maintenance() returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.trips set status = 'boarding'
  where status = 'scheduled' and departs_at <= now() + interval '60 minutes' and departs_at > now();

  with expired as (
    update public.reservations set status = 'expired'
    where status = 'reserved' and expires_at <= now()
    returning id
  )
  update public.tickets set status = 'cancelled'
  where reservation_id in (select id from expired) and status = 'reserved';

  with departed as (
    update public.trips set status = 'departed'
    where status in ('scheduled', 'boarding') and departs_at <= now()
    returning id
  )
  update public.tickets set status = 'no_show'
  where trip_id in (select id from departed) and status in ('reserved', 'issued');

  with arrived as (
    update public.trips t set status = 'arrived'
    from public.routes r
    where r.id = t.route_id and t.status = 'departed'
      and t.departs_at + make_interval(mins => r.duration_min) <= now()
    returning t.id
  )
  update public.reservations set status = 'completed'
  where trip_id in (select id from arrived) and status = 'issued';
end;
$$;
revoke all on function private.run_maintenance() from public, anon, authenticated;

select cron.schedule('barkode-maintenance', '*/5 * * * *', 'select private.run_maintenance()');

-- ---------------------------------------------------------------- grants
revoke all on function public.quote_reservation(uuid, jsonb, jsonb) from public, anon;
revoke all on function public.create_reservation(uuid, jsonb, jsonb) from public, anon;
revoke all on function public.cancel_reservation(uuid) from public, anon;
revoke all on function public.reservation_qr(uuid) from public, anon;
grant execute on function public.quote_reservation(uuid, jsonb, jsonb) to authenticated;
grant execute on function public.create_reservation(uuid, jsonb, jsonb) to authenticated;
grant execute on function public.cancel_reservation(uuid) to authenticated;
grant execute on function public.reservation_qr(uuid) to authenticated;

alter publication supabase_realtime add table public.reservations, public.tickets;
