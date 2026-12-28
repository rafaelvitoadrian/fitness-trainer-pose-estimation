#!/bin/sh
set -eu
cd "$(dirname "$0")"
bt="${BUILD_TOOLS:-${ANDROID_HOME:?}/build-tools/35.0.0}"
: "${FORMLAB_KEYSTORE:?Set the path to the release PKCS12 keystore}"
: "${FORMLAB_STORE_PASS:?Set the release key password}"
"$bt/zipalign" -c -P 16 4 ../bin/formlab-unsigned.apk
"$bt/apksigner" sign --ks "$FORMLAB_KEYSTORE" --ks-key-alias "${FORMLAB_ALIAS:-formlab}" \
  --ks-pass env:FORMLAB_STORE_PASS --key-pass env:FORMLAB_STORE_PASS \
  --out ../bin/formlab-release.apk ../bin/formlab-unsigned.apk
"$bt/apksigner" verify --verbose --print-certs ../bin/formlab-release.apk
