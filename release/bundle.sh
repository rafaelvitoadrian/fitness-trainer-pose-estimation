#!/usr/bin/env bash
# JAR signing is required for AAB. apksigner is only used for the APK.
set -euo pipefail
mode=$1
root=${2:-bin}
bundle="$root/formlab-release.aab"
if [[ "$mode" == sign ]]; then
  : "${FORMLAB_KEYSTORE:?}" "${FORMLAB_STORE_PASS:?}"
  jarsigner -keystore "$FORMLAB_KEYSTORE" -storetype PKCS12 \
    -storepass:env FORMLAB_STORE_PASS -keypass:env FORMLAB_STORE_PASS \
    -signedjar "$bundle" "$root/formlab-unsigned.aab" "${FORMLAB_ALIAS:-formlab}"
  exit
fi
test "$mode" = verify
bt=${BUNDLETOOL:-"$root/bundletool.jar"}
if [[ ! -e "$bt" ]];then
  curl -fsSL --retry 3 https://github.com/google/bundletool/releases/download/1.18.2/bundletool-all-1.18.2.jar -o "$bt"
fi
echo "378b5434cd1378bef6b2bc527b8c7f0ff2584b273830335bce54d6d0813c8584  $bt" | sha256sum -c -
java -jar "$bt" validate --bundle="$bundle" > /dev/null
java -jar "$bt" dump manifest --bundle="$bundle" > "$root/bundle-manifest.xml"
jarsigner -verify "$bundle"
java release/VerifyBundle.java "$bundle"
python3 release/check-bundle.py "$bundle" "$root/bundle-manifest.xml" "$(./release/check-version.sh)"
