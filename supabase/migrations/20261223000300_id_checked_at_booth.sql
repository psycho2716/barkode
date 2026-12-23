-- ID photos are no longer verified by the system: booth staff look at the ID while taking payment and, if it
-- isn't valid, charge that passenger the regular fare. Discounts apply at booking (the age rule still does).

create or replace function private.discount_ineligibility(
  p_discount public.discount_types, p_id_status public.id_status, p_verified_id_type public.id_type, p_age integer
) returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when p_discount.percent > 0 and p_discount.min_age is not null and p_age < p_discount.min_age
      then format('Must be at least %s on the day of the trip', p_discount.min_age)
  end;
$$;

-- Same signature as before, so installed apps keep working: it now only keeps the photo for staff to look at.
create or replace function public.submit_id_reading(
  p_traveler_id uuid, p_id_type public.id_type, p_photo_path text, p_name_on_id text, p_birth_date_on_id date
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if not exists (select 1 from public.travelers where id = p_traveler_id and account_id = v_uid) then
    raise exception 'Traveler not found';
  end if;
  if p_photo_path is null or split_part(p_photo_path, '/', 1) <> v_uid::text
     or not exists (select 1 from storage.objects where bucket_id = 'id-photos' and name = p_photo_path) then
    raise exception 'Upload the ID photo first';
  end if;
  insert into public.id_verifications (traveler_id, id_type, id_photo_path, result)
  values (p_traveler_id, p_id_type, p_photo_path, 'needs_review');
  return jsonb_build_object('result', 'needs_review',
    'message', 'ID photo saved. Bring the ID: staff check it when you pay.');
end;
$$;

drop function public.review_id(uuid, boolean);
drop function private.enforce_discount(uuid);

-- The discount staff refused (null when none was), so a mistaken tap can be undone.
alter table public.tickets
  add column rejected_discount_type_id uuid references public.discount_types (id),
  add column discount_rejected_by uuid references auth.users (id) on delete set null,
  add column discount_rejected_at timestamptz;
create index tickets_rejected_discount_type_id_idx on public.tickets (rejected_discount_type_id);
create index tickets_discount_rejected_by_idx on public.tickets (discount_rejected_by);

create function public.set_ticket_discount_rejected(p_ticket_id uuid, p_rejected boolean) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_res public.reservations;
  v_t public.tickets;
  v_disc public.discount_types;
  v_base integer;
  v_fare integer;
begin
  if not private.is_staff() then raise exception 'Staff only' using errcode = '42501'; end if;
  select r.* into v_res from public.reservations r
  join public.tickets tk on tk.reservation_id = r.id where tk.id = p_ticket_id for update of r;
  if not found or v_res.company_id is distinct from private.my_company() then raise exception 'Ticket not found'; end if;
  select * into v_t from public.tickets where id = p_ticket_id;
  if v_res.status <> 'reserved' or v_res.expires_at <= now() or v_t.status <> 'reserved' then
    raise exception 'The fare can only change before payment';
  end if;
  if (v_t.rejected_discount_type_id is not null) = p_rejected then return; end if;

  if p_rejected then
    select * into v_disc from public.discount_types where code = 'regular' and company_id = v_res.company_id;
    if v_t.discount_type_id = v_disc.id then raise exception 'This ticket already pays the regular fare'; end if;
  else
    select * into v_disc from public.discount_types where id = v_t.rejected_discount_type_id;
  end if;
  select f.price_centavos into v_base from public.fares f
  join public.trips t on t.route_id = f.route_id where t.id = v_t.trip_id and f.class_id = v_t.class_id;
  if v_base is null then raise exception 'No fare for this class on this route'; end if;
  v_fare := private.apply_discount(v_base, v_disc.percent);
  if v_t.free_with_vehicle then v_fare := private.fare_with_vehicle(v_t.trip_id, v_disc.id, v_fare); end if;

  update public.tickets
  set discount_type_id = v_disc.id, fare_centavos = v_fare,
      rejected_discount_type_id = case when p_rejected then v_t.discount_type_id end,
      discount_rejected_by = case when p_rejected then auth.uid() end,
      discount_rejected_at = case when p_rejected then now() end
  where id = v_t.id;
  perform private.recompute_reservation_total(v_res.id);
end;
$$;
revoke all on function public.set_ticket_discount_rejected(uuid, boolean) from public, anon;
grant execute on function public.set_ticket_discount_rejected(uuid, boolean) to authenticated;

create or replace function private.refresh_traveler_tickets(p_traveler_id uuid) returns void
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
    select tk.id, tk.trip_id, tk.class_id, tk.reservation_id, tk.free_with_vehicle, tk.rejected_discount_type_id, tr.full_name, tr.address, tr.contact_number
    from public.tickets tk
    join public.trips t on t.id = tk.trip_id
    join public.travelers tr on tr.id = tk.traveler_id
    where tk.traveler_id = p_traveler_id and tk.status = 'reserved' and t.departs_at > now()
  loop
    select * into v_q from private.quote_ticket(v_t.trip_id, v_t.class_id, p_traveler_id);
    -- Staff refused this ticket's discount at the booth: it stays at the regular fare.
    if v_t.rejected_discount_type_id is not null then
      v_q.fare := v_q.base_fare;
      select d.id into v_q.discount_type_id from public.discount_types d
      join public.trips t on t.company_id = d.company_id where t.id = v_t.trip_id and d.code = 'regular';
    end if;
    if v_t.free_with_vehicle then
      v_q.fare := private.fare_with_vehicle(v_t.trip_id, v_q.discount_type_id, v_q.fare);
    end if;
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
        'fare', tk.fare_centavos, 'free_with_vehicle', tk.free_with_vehicle, 'status', tk.status, 'traveler_id', tk.traveler_id,
        'discount_rejected', tk.rejected_discount_type_id is not null,
        'rejected_discount', (select x.name from public.discount_types x where x.id = tk.rejected_discount_type_id),
        'id_photo_path', (select v.id_photo_path from public.id_verifications v
                          where v.traveler_id = tk.traveler_id order by v.created_at desc limit 1),
        'id_type', (select v.id_type from public.id_verifications v
                    where v.traveler_id = tk.traveler_id order by v.created_at desc limit 1)
      ) order by tk.created_at, tk.id), '[]')
      from public.tickets tk
      join public.accommodation_classes c on c.id = tk.class_id
      join public.discount_types d on d.id = tk.discount_type_id
      where tk.reservation_id = v_res.id and tk.status <> 'cancelled'),
    'services', (
      select coalesce(jsonb_agg(jsonb_build_object('name', s.name, 'quantity', s.quantity,
        'plate_number', s.plate_number, 'price', s.price_centavos) order by s.created_at), '[]')
      from public.reservation_services s where s.reservation_id = v_res.id)
  );
end;
$$;

-- Nobody stays suspended for a mismatch (a manual suspension by an admin is untouched).
update public.profiles set suspended = false, mismatch_count = 0 where mismatch_count >= 3;

-- Unpaid upcoming tickets get the discounts their travelers asked for.
do $$
begin
  perform private.refresh_traveler_tickets(id) from public.travelers where discount_code <> 'regular';
end;
$$;
