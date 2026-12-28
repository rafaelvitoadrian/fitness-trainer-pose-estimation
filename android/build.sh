#!/bin/sh
set -eu
cd "$(dirname "$0")"
bt="${BUILD_TOOLS:-${ANDROID_HOME:-}/build-tools/35.0.0}"
jar="${ANDROID_JAR:-${ANDROID_HOME:-}/platforms/android-35/android.jar}"
src=app/src/main
out=$(mktemp -d)
mkdir -p "$out/classes" ../bin
test -s ../web/dist/engine.wasm
sed 's/<manifest /<manifest package="id.formlab.app" /' "$src/AndroidManifest.xml" > "$out/AndroidManifest.xml"
"$bt/aapt" package -f -M "$out/AndroidManifest.xml" -S "$src/res" -I "$jar" -A ../web/dist -0 wasm -0 task -0 mp4 -F "$out/raw.apk"
java -m jdk.compiler/com.sun.tools.javac.Main -source 8 -target 8 -bootclasspath "$bt/core-lambda-stubs.jar:$jar" -d "$out/classes" "$src/java/id/formlab/app/MainActivity.java"
"$bt/d8" --min-api 26 --lib "$jar" --output "$out" "$out"/classes/id/formlab/app/*.class
(cd "$out"; "$bt/aapt" add raw.apk classes.dex)
"$bt/zipalign" -f 4 "$out/raw.apk" "$out/aligned.apk"
key="${KEYSTORE:-$HOME/.android/debug.keystore}"
if [ ! -f "$key" ]; then
 mkdir -p "$(dirname "$key")"
 keytool -genkeypair -keystore "$key" -alias androiddebugkey -storepass android -keypass android -keyalg RSA -keysize 2048 -validity 10000 -dname 'CN=Android Debug,O=Android,C=US'
fi
"$bt/apksigner" sign --ks "$key" --ks-pass pass:android --out ../bin/formlab-debug.apk "$out/aligned.apk"
"$bt/apksigner" verify --verbose ../bin/formlab-debug.apk
