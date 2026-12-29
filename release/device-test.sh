#!/usr/bin/env bash
# Run only on an owner-authorized physical device. Do not change the user's
# radios, access photos, read logs, delete app data or grant camera permission.
set -euo pipefail
serial=${ANDROID_SERIAL:?Set ANDROID_SERIAL to a physical device shown by adb devices}
apk=${1:?Supply signed APK}
out=${2:-device-check}
device() { adb -s "$serial" "$@"; }
test "$(device get-state)" = device
prop(){ device shell getprop "$1" | tr -d '\r'; }
if [[ "$(prop ro.kernel.qemu)" == 1 || "$(prop ro.boot.qemu)" == 1 ]];then echo 'Physical device required';exit 2;fi
api=$(prop ro.build.version.sdk)
test "$api" -ge 26
version=$(./release/check-version.sh)
variant=35
if [[ $api -lt 28 ]];then variant=26;fi
./release/verify.sh "$apk" "$variant" "$version"
# Keep installed data, reject downgrades and signatures from another key.
device install -r "$apk"
umask 077
mkdir -p "$out"
{
  echo "Android API $api"
  echo "Model $(prop ro.product.model)"
  echo "ABI $(prop ro.product.cpu.abi)"
  echo "Page size $(device shell getconf PAGE_SIZE)"
  sha256sum "$apk"
  device shell am start -W -n id.formlab.mobile/id.formlab.app.MainActivity
  sleep 5
  device shell pidof id.formlab.mobile >/dev/null
  device shell dumpsys package id.formlab.mobile | grep -E 'versionCode=|versionName='
  device shell dumpsys meminfo id.formlab.mobile | grep -E 'TOTAL PSS|TOTAL:|TOTAL +[0-9]' || true
} | tee "$out/start.txt"
echo 'Complete release/Checklist.md before reporting physical-device results.'
# Optional time series, collected only when explicitly requested. No logcat,
# identifiers, media or other apps' memory dumps.
samples=${SAMPLES:-0}
[[ "$samples" =~ ^[0-9]{1,2}$ ]] && (( samples<=30 )) || exit 2
for ((i=0;i<samples;i++));do
  {
    date -u +%FT%TZ
    device shell dumpsys battery | grep -E 'level:|temperature:|status:' || true
    device shell dumpsys thermalservice | grep -i 'thermal status' || true
    device shell dumpsys meminfo id.formlab.mobile | grep -E 'TOTAL PSS|TOTAL:|TOTAL +[0-9]' || true
    device shell dumpsys gfxinfo id.formlab.mobile | grep -E 'Total frames rendered|Janky frames|percentile:' || true
  } | tee -a "$out/metrics.txt"
  if (( i+1 < samples ));then sleep 30;fi
done
