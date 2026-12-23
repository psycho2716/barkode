#!/usr/bin/env bash
# Runs inside android-emulator-runner: install the APK, put the phone in Batangas City, run the journey.
# $1: folder for the screenshots
set -euo pipefail
adb wait-for-device
adb install -r -g apps/mobile/android/app/build/outputs/apk/release/app-release.apk
adb emu geo fix 121.0583 13.7565
python3 .github/android-testers/journey.py .testers "${1:-android-test-results}"
