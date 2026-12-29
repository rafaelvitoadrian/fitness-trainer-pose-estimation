#!/bin/bash
set -eu -o pipefail
adb install -r -g bin/formlab-debug.apk
adb install -r -g bin/formlab-test.apk
adb shell svc wifi disable
adb shell svc data disable
trap 'mkdir -p emulator; adb pull /sdcard/Android/data/id.formlab.mobile.debug/files/. emulator/ || true; adb logcat -d -t 800 > emulator/logcat.txt || true' EXIT
adb shell am instrument -w id.formlab.mobile.debug.test/androidx.test.runner.AndroidJUnitRunner | tee /tmp/results.txt
grep -q 'OK (5 tests)' /tmp/results.txt
