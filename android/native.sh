#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
ndk=${ANDROID_NDK_HOME:-${ANDROID_HOME:?}/ndk/27.2.12479018}
host=$(uname -s | tr '[:upper:]' '[:lower:]')-x86_64
toolchain=$ndk/toolchains/llvm/prebuilt/$host/bin
out=android/app/build/generated/native
for row in arm64-v8a:arm64:aarch64-linux-android armeabi-v7a:arm:armv7a-linux-androideabi x86_64:amd64:x86_64-linux-android x86:386:i686-linux-android; do
  abi=${row%%:*}
  arch=${row#*:}
  mkdir -p "$out/$abi"
  CC="$toolchain/${row##*:}26-clang" GOOS=android GOARCH=${arch%%:*} CGO_ENABLED=1 \
    go build -trimpath -buildmode=c-shared -ldflags='-s -w -extldflags=-Wl,-z,max-page-size=16384' \
    -o "$out/$abi/libscore.so" ./cmd/mobile
done
