#!/usr/bin/env bash
# Runs inside android-emulator-runner: install the APK, put the phone in Batangas City, run the journey.
# $1: folder for the screenshots
set -euo pipefail
adb wait-for-device
# a busy runner makes system apps "not respond"; their dialogs cover the app
adb shell settings put global hide_error_dialogs 1
sleep 30
# A Google image keeps updating its own services long after boot, and everything stops responding
# meanwhile: wait (up to 5 more minutes) until the load has come down.
for _ in $(seq 60); do
  load=$(adb shell cat /proc/loadavg | cut -d. -f1)
  [ "$load" -lt 4 ] && break
  sleep 5
done
echo "emulator load before the test: $(adb shell cat /proc/loadavg)"
adb install -r -g "$RUNNER_TEMP/app.apk"
adb emu geo fix 121.0583 13.7565
# A sailing that is already boarding but still open for reservations (30 to 60 minutes out), so the
# journey books one at any hour. Added here, not in the seed: the build before this takes too long.
docker exec -i supabase_db_barkode psql -U postgres -q -v ON_ERROR_STOP=1 <<'SQL'
insert into public.trips (route_id, vessel_id, departs_at, status)
select route_id, vessel_id, date_trunc('minute', now()) + interval '55 minutes', 'boarding'
from public.trips t
join public.routes r on r.id = t.route_id
join public.ports p on p.id = r.origin_port_id
where p.name = 'Batangas Port' and r.company_id = '5a3b1e00-0000-4000-8000-000000000001'
limit 1
on conflict (vessel_id, departs_at) do nothing;
SQL
python3 .github/android-testers/journey.py .testers "${1:-android-test-results}"
