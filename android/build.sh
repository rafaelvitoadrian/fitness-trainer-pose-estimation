#!/bin/sh
set -eu
cd "$(dirname "$0")"
mkdir -p ../bin
./native.sh
for name in pose.task pose-full.task pose-heavy.task; do
  test -s "../web/public/$name" || { echo "Missing $name. Run ./build.sh in the repository root first." >&2; exit 1; }
done
gradle="${GRADLE:-./gradlew}"
"$gradle" -Pandroid8="${ANDROID8:-false}" :app:assembleDebug :app:assembleDebugAndroidTest :app:assembleRelease
cp app/build/outputs/apk/debug/app-debug.apk ../bin/formlab-debug.apk
cp app/build/outputs/apk/androidTest/debug/app-debug-androidTest.apk ../bin/formlab-test.apk
cp app/build/outputs/apk/release/app-release-unsigned.apk ../bin/formlab-unsigned.apk
if [ "${ANDROID8:-false}" != true ]; then
  "$gradle" -Pandroid8=false :app:bundleRelease
  cp app/build/outputs/bundle/release/app-release.aab ../bin/formlab-unsigned.aab
fi
if [ -n "${FORMLAB_KEYSTORE:-}" ]; then
  ./sign.sh
fi
