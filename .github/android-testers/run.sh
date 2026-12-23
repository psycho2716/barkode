#!/usr/bin/env bash
# Runs inside android-emulator-runner: install the APK, put the phone in Batangas City, run the journey.
# $1: folder for the screenshots
set -euo pipefail
adb wait-for-device
# a busy runner makes system apps "not respond"; their dialogs cover the app
adb shell settings put global hide_error_dialogs 1
sleep 30
adb install -r -g "$RUNNER_TEMP/app.apk"
adb emu geo fix 121.0583 13.7565
python3 .github/android-testers/journey.py .testers "${1:-android-test-results}"
