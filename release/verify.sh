#!/usr/bin/env bash
set -euo pipefail
bt="${BUILD_TOOLS:-${ANDROID_HOME:?}/build-tools/35.0.0}"
apk=$1
api=$2
version=$3
fingerprint=e42206bdf025c4f7b6b98c170f50e87b12168d81f1a097b55285065aefc09d5f
"$bt/zipalign" -c -P 16 4 "$apk"
cert=$("$bt/apksigner" verify --print-certs "$apk")
test "$(sed -n 's/^Signer #[0-9]* certificate SHA-256 digest: //p' <<<"$cert")" = "$fingerprint"
info=$("$bt/aapt" dump badging "$apk")
grep -Fq "package: name='id.formlab.mobile' " <<<"$info"
grep -Fq "versionName='$version'" <<<"$info"
min=28
if [[ $api = 26 ]]; then min=26; fi
grep -Fxq "sdkVersion:'$min'" <<<"$info"
unzip -p "$apk" assets/anatomy.json | cmp - web/src/anatomy.json
for name in pose.task pose-full.task pose-heavy.task; do
  unzip -p "$apk" "assets/$name" | cmp - "web/public/$name"
done
for cue in web/public/coach/*.wav; do
  unzip -p "$apk" "assets/coach/${cue##*/}" | cmp - "$cue"
done
echo "Verified $apk (minSdk $min)"
