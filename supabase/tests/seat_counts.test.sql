-- Seat-count triggers and the no-overbooking guard. Runs inside a transaction that is rolled back.
-- Run with: psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/seat_counts.test.sql
-- (or via the Management API query endpoint). Any failed check raises an exception.
begin;

do $$
declare
  v_trip uuid;
  v_eco uuid;
  v_tour uuid;
  v_regular uuid;
  v_res uuid;
  v_t1 uuid;
  v_taken int;
  v_left int;
begin
  select id into v_eco from public.accommodation_classes where name = 'Economy';
  select id into v_tour from public.accommodation_classes where name = 'Tourist';
  select id into v_regular from public.discount_types where code = 'regular';
  select t.id into v_trip from public.trips t join public.vessels v on v.id = t.vessel_id
    where v.name = 'MV Sample Pearl' and t.departs_at > now() + interval '1 day' order by t.departs_at limit 1;

  -- A small capacity makes overbooking easy to provoke.
  update public.trip_seat_counts set capacity = 2 where trip_id = v_trip and class_id = v_eco;

  insert into public.reservations (trip_id, source, total_centavos) values (v_trip, 'walk_in', 0) returning id into v_res;
  insert into public.tickets (trip_id, reservation_id, full_name, age, class_id, discount_type_id, fare_centavos)
    values (v_trip, v_res, 'Test One', 30, v_eco, v_regular, 25000) returning id into v_t1;
  insert into public.tickets (trip_id, reservation_id, full_name, age, class_id, discount_type_id, fare_centavos)
    values (v_trip, v_res, 'Test Two', 31, v_eco, v_regular, 25000);

  select taken into v_taken from public.trip_seat_counts where trip_id = v_trip and class_id = v_eco;
  if v_taken <> 2 then raise exception 'expected 2 taken, got %', v_taken; end if;
  select seats_left into v_left from public.trip_availability where trip_id = v_trip and class_id = v_eco;
  if v_left <> 0 then raise exception 'expected 0 seats left, got %', v_left; end if;

  -- A third Economy ticket must be refused.
  begin
    insert into public.tickets (trip_id, reservation_id, full_name, age, class_id, discount_type_id, fare_centavos)
      values (v_trip, v_res, 'Test Three', 32, v_eco, v_regular, 25000);
    raise exception 'overbooking was allowed';
  exception when check_violation then
    null; -- expected
  end;

  -- Issuing and boarding keep the seat; cancelling frees it.
  update public.tickets set status = 'issued' where id = v_t1;
  update public.tickets set status = 'boarded' where id = v_t1;
  select taken into v_taken from public.trip_seat_counts where trip_id = v_trip and class_id = v_eco;
  if v_taken <> 2 then raise exception 'issue/board changed taken to %', v_taken; end if;
  update public.tickets set status = 'cancelled' where id = v_t1;
  select taken into v_taken from public.trip_seat_counts where trip_id = v_trip and class_id = v_eco;
  if v_taken <> 1 then raise exception 'cancel should free a seat, taken = %', v_taken; end if;

  -- Moving a ticket to another class moves the seat.
  update public.tickets set status = 'reserved' where id = v_t1;
  update public.tickets set class_id = v_tour where id = v_t1;
  select taken into v_taken from public.trip_seat_counts where trip_id = v_trip and class_id = v_eco;
  if v_taken <> 1 then raise exception 'class change left economy taken = %', v_taken; end if;
  select taken into v_taken from public.trip_seat_counts where trip_id = v_trip and class_id = v_tour;
  if v_taken <> 1 then raise exception 'class change left tourist taken = %', v_taken; end if;

  -- Pearl has no Business seats.
  begin
    update public.tickets set class_id = (select id from public.accommodation_classes where name = 'Business') where id = v_t1;
    raise exception 'a class the vessel lacks was allowed';
  exception when check_violation then
    null;
  end;

  -- Deleting the reservation cascades to its tickets and frees their seats.
  delete from public.reservations where id = v_res;
  select coalesce(sum(taken), 0) into v_taken from public.trip_seat_counts where trip_id = v_trip;
  if v_taken <> 0 then raise exception 'delete left % seats taken', v_taken; end if;

  -- The public counter view sees the trip.
  if not exists (select 1 from public.counter_board where trip_id = v_trip) then
    raise exception 'trip missing from counter_board';
  end if;

  raise notice 'seat_counts tests passed';
end;
$$;

select 'seat_counts tests passed' as result;
rollback;
