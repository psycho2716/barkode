-- Phase 5: ID checks. The app reads the name and birth date off the ID photo on the phone (ML Kit) and
-- sends them here; this compares them with the traveler's entries. Mirrors packages/shared/src/id-match.ts.

alter type public.id_verification_result add value if not exists 'unreadable';

create extension if not exists unaccent with schema extensions;

-- "Peña-Cruz, Ma." -> "PENA CRUZ MA"
create function private.normalize_name(p_name text) returns text
language sql
stable
set search_path = ''
as $$
  select trim(regexp_replace(
    regexp_replace(upper(extensions.unaccent(coalesce(p_name, ''))), '[^A-Z0-9 ]+', ' ', 'g'),
    '\s+', ' ', 'g'));
$$;

-- Full words (2+ letters) of a name, without suffixes such as JR or III.
create function private.name_words(p_name text) returns text[]
language sql
stable
set search_path = ''
as $$
  select coalesce(array_agg(distinct w), '{}')
  from unnest(string_to_array(private.normalize_name(p_name), ' ')) as w
  where length(w) > 1 and w not in ('JR', 'SR', 'II', 'III', 'IV');
$$;

-- Every full word the passenger entered is on the ID, and each extra word on the ID is covered by a
-- middle initial the passenger typed ("Juan P. Dela Cruz" matches "DELA CRUZ, JUAN PEREZ", but "Maria Clara"
-- does not match "SANTOS, MARIA CLARA"). Word order, case, accents and punctuation are ignored.
create function private.names_match(p_entered text, p_on_id text) returns boolean
language sql
stable
set search_path = ''
as $$
  with a as (select private.name_words(p_entered) as w), b as (select private.name_words(p_on_id) as w),
  initials as (
    select coalesce(array_agg(x), '{}') as i
    from unnest(string_to_array(private.normalize_name(p_entered), ' ')) as x
    where length(x) = 1
  ),
  extra as (select coalesce(array_agg(x), '{}') as e from a, b, unnest(b.w) as x where not x = any (a.w))
  select cardinality(a.w) > 0 and cardinality(b.w) > 0
     and a.w <@ b.w
     and cardinality(extra.e) <= cardinality(initials.i)
     and (select bool_and(left(e, 1) = any (initials.i)) from unnest(extra.e) as e) is not false
  from a, b, initials, extra;
$$;

-- "JUAN DELA CRUZ" -> "Juan Dela Cruz" (ID text is usually upper case).
create function private.tidy_name(p_name text) returns text
language sql
immutable
set search_path = ''
as $$
  select initcap(trim(regexp_replace(p_name, '\s+', ' ', 'g')));
$$;

-- Drop a discount the traveler's (now ID-backed) details don't support. Returns the reason or null.
create function private.enforce_discount(p_traveler_id uuid) returns text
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
  select * into v_disc from public.discount_types where id = v_tr.discount_type_id;
  if not found or v_disc.percent = 0 then return null; end if;
  v_reason := private.discount_ineligibility(v_disc, v_tr.id_status, v_tr.verified_id_type,
                                             private.age_on(v_tr.birth_date, now()));
  if v_reason is not null then
    perform set_config('barkode.system_update', 'on', true);
    update public.travelers set discount_type_id = (select id from public.discount_types where code = 'regular')
    where id = p_traveler_id;
    perform set_config('barkode.system_update', '', true);
    return format('%s fare removed: %s', v_disc.name, v_reason);
  end if;
  return null;
end;
$$;
revoke all on function private.enforce_discount(uuid) from public, anon, authenticated;

-- Submit what the app read off an ID photo.
-- Returns {result: verified | mismatch | retake | needs_review, message, changes: [..]}.
create function public.submit_id_reading(
  p_traveler_id uuid, p_id_type public.id_type, p_photo_path text, p_name_on_id text, p_birth_date_on_id date
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_tr public.travelers;
  v_failed integer;
  v_changes text[] := '{}';
  v_name_ok boolean;
  v_date_ok boolean;
  v_discount_note text;
  v_count integer;
  v_suspended boolean;
begin
  if v_uid is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into v_tr from public.travelers where id = p_traveler_id and account_id = v_uid for update;
  if not found then raise exception 'Traveler not found'; end if;
  if p_photo_path is null or split_part(p_photo_path, '/', 1) <> v_uid::text
     or not exists (select 1 from storage.objects where bucket_id = 'id-photos' and name = p_photo_path) then
    raise exception 'Upload the ID photo first';
  end if;

  -- Unreadable: ask for a retake; the second failure goes to the staff review list.
  if nullif(trim(p_name_on_id), '') is null or p_birth_date_on_id is null then
    select count(*) into v_failed from public.id_verifications
    where traveler_id = p_traveler_id and result = 'unreadable'
      and created_at > coalesce((select max(created_at) from public.id_verifications
                                 where traveler_id = p_traveler_id and result <> 'unreadable'), '-infinity');
    if v_failed + 1 < 2 then
      insert into public.id_verifications (traveler_id, id_type, id_photo_path, name_on_id, birth_date_on_id, result, reason)
      values (p_traveler_id, p_id_type, p_photo_path, p_name_on_id, p_birth_date_on_id, 'unreadable',
              'The name or birth date could not be read');
      return jsonb_build_object('result', 'retake',
        'message', 'We couldn''t read the name and birth date. Retake the photo in good light, without glare.');
    end if;
    insert into public.id_verifications (traveler_id, id_type, id_photo_path, name_on_id, birth_date_on_id, result, reason)
    values (p_traveler_id, p_id_type, p_photo_path, p_name_on_id, p_birth_date_on_id, 'needs_review',
            'Unreadable after two tries');
    return jsonb_build_object('result', 'needs_review',
      'message', 'Booth staff will check this ID. Until then the regular fare applies.');
  end if;

  v_name_ok := private.names_match(v_tr.full_name, p_name_on_id);
  v_date_ok := v_tr.birth_date = p_birth_date_on_id;

  perform set_config('barkode.system_update', 'on', true);
  if v_name_ok and v_date_ok then
    update public.travelers set id_status = 'verified', verified_id_type = p_id_type where id = p_traveler_id;
    v_discount_note := private.enforce_discount(p_traveler_id);
    insert into public.id_verifications (traveler_id, id_type, id_photo_path, name_on_id, birth_date_on_id,
                                         result, reason, verified_at)
    values (p_traveler_id, p_id_type, p_photo_path, p_name_on_id, p_birth_date_on_id, 'verified', v_discount_note, now());
    perform set_config('barkode.system_update', '', true);
    return jsonb_build_object('result', 'verified',
      'message', coalesce('ID verified. ' || v_discount_note, 'ID verified.'),
      'changes', to_jsonb(array_remove(array[v_discount_note], null)));
  end if;

  -- Mismatch: the ID's details replace the entries.
  if not v_name_ok then
    v_changes := v_changes || format('Name changed from "%s" to "%s"', v_tr.full_name, private.tidy_name(p_name_on_id));
  end if;
  if not v_date_ok then
    v_changes := v_changes || format('Birth date changed from %s to %s', v_tr.birth_date, p_birth_date_on_id);
  end if;
  update public.travelers
  set full_name = case when v_name_ok then full_name else private.tidy_name(p_name_on_id) end,
      birth_date = p_birth_date_on_id,
      id_status = 'mismatch',
      verified_id_type = p_id_type
  where id = p_traveler_id;
  v_discount_note := private.enforce_discount(p_traveler_id);
  if v_discount_note is not null then v_changes := v_changes || v_discount_note; end if;
  insert into public.id_verifications (traveler_id, id_type, id_photo_path, name_on_id, birth_date_on_id,
                                       result, reason, verified_at)
  values (p_traveler_id, p_id_type, p_photo_path, p_name_on_id, p_birth_date_on_id, 'mismatch',
          array_to_string(v_changes, '; '), now());
  perform set_config('barkode.system_update', '', true);

  update public.profiles
  set mismatch_count = mismatch_count + 1,
      suspended = suspended or mismatch_count + 1 >= 3
  where id = v_uid
  returning mismatch_count, suspended into v_count, v_suspended;
  if v_suspended then
    v_changes := v_changes || 'Your account is suspended from reserving until an admin reviews it (3 ID mismatches)'::text;
  end if;

  return jsonb_build_object('result', 'mismatch',
    'message', 'Your details didn''t match the ID, so we updated them from the ID.',
    'changes', to_jsonb(v_changes), 'mismatch_count', v_count, 'suspended', v_suspended);
end;
$$;

-- Staff decision on an ID the app couldn't read: approve (the entries match the photo) or reject.
create function public.review_id(p_verification_id uuid, p_approve boolean) returns void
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
  if not found or v_v.result <> 'needs_review' then raise exception 'Nothing to review'; end if;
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

revoke all on function public.submit_id_reading(uuid, public.id_type, text, text, date) from public, anon;
revoke all on function public.review_id(uuid, boolean) from public, anon;
grant execute on function public.submit_id_reading(uuid, public.id_type, text, text, date) to authenticated;
grant execute on function public.review_id(uuid, boolean) to authenticated;
revoke all on function private.normalize_name(text), private.name_words(text), private.names_match(text, text),
  private.tidy_name(text) from public, anon;
