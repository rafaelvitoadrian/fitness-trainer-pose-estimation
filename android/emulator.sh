#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
work=$(mktemp -d)
port=18793
cleanup() {
  mkdir -p emulator
  adb pull /sdcard/Android/data/id.formlab.mobile.debug/files/. emulator/ || true
  adb logcat -d -t 800 > emulator/logcat.txt || true
  adb reverse --remove tcp:$port || true
  touch "$work/done"
  if [[ -n "${fixture:-}" ]]; then wait "$fixture" || cat "$work/fixture.log"; fi
  find "$work" -maxdepth 1 -type f -delete
  rmdir "$work"
}
trap cleanup EXIT
openssl req -new -x509 -newkey rsa:2048 -nodes -days 1 -subj '/CN=127.0.0.1' \
  -addext 'subjectAltName=IP:127.0.0.1' -keyout "$work/key.pem" -out "$work/cert.pem" 2>/dev/null
go test -c -o "$work/fixture" ./cmd/server
FORMLAB_EMULATOR_DIR="$work" "$work/fixture" -test.run '^TestAndroidHTTPSFixture$' >"$work/fixture.log" 2>&1 &
fixture=$!
for _ in {1..100}; do
  if [[ -s "$work/address" ]]; then break; fi
  sleep .1
done
address=$(cat "$work/address")
curl --noproxy '*' --cacert "$work/cert.pem" -fsS "https://$address/health"
adb install -r -g bin/formlab-debug.apk
adb install -r -g bin/formlab-test.apk
# Oreo's shell UID lacks CHANGE_WIFI_STATE. The Google APIs emulator is
# debuggable. Run only the radio controls as root on this disposable AVD.
if [[ "$(adb shell getprop ro.build.version.sdk | tr -d '\r')" == 26 ]]; then
  [[ "$(adb shell getprop ro.kernel.qemu | tr -d '\r')" == 1 ]]
  adb root
  adb wait-for-device
  adb shell svc wifi disable
  adb shell svc data disable
  adb unroot
  adb wait-for-device
else
  adb shell svc wifi disable
  adb shell svc data disable
fi
adb reverse tcp:$port tcp:"${address##*:}"
# Only the test process trusts this one-off certificate.
certificate=$(openssl x509 -in "$work/cert.pem" -outform DER | openssl base64 -A)
adb shell am instrument -w -e fixtureCert "$certificate" -e fixturePort "$port" \
  id.formlab.mobile.debug.test/androidx.test.runner.AndroidJUnitRunner | tee "$work/results.txt"
grep -q 'OK (11 tests)' "$work/results.txt"
