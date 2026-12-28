#!/bin/sh
set -eu
mkdir -p bin web/public/wasm
[ -d web/node_modules ] || (cd web && npm ci)
cp -R web/node_modules/@mediapipe/tasks-vision/wasm/. web/public/wasm/
cp "$(go env GOROOT)/lib/wasm/wasm_exec.js" web/public/
GOOS=js GOARCH=wasm go build -trimpath -ldflags="-s -w" -o web/public/engine.wasm ./cmd/wasm
CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o bin/gerak ./cmd/server
(cd web && npm run build && GOROOT="$(go env GOROOT)" node notices.mjs)
for arch in amd64 arm64; do
  GOOS=linux GOARCH=$arch CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o bin/gerak-$arch ./cmd/server
done
