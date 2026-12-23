-- Owner's decision: a bicycle costs less than the cheapest fare, so it carries no free passenger.
update public.service_rates set free_passengers = 0 where name = 'Bicycle';
