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
python3 .github/android-testers/journey.py .testers "${1:-android-test-results}"
