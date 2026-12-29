#!/usr/bin/env bash
# Sign the exact files from a successful main CI run on a trusted machine.
# Only public binary deltas and digests are sent to GitHub.
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
: "${FORMLAB_KEYSTORE:?Set an absolute path to the original PKCS12}"
: "${FORMLAB_STORE_PASS:?Provide the keystore password through the environment}"
run=${1:?Usage: release/local-sign.sh CI_RUN_ID}
[[ $run =~ ^[0-9]+$ ]]
sha=$(git rev-parse HEAD)
tag="v$(./release/check-version.sh)"
test "$(git ls-remote origin refs/heads/main | cut -f1)" = "$sha"
test "$(gh api "repos/{owner}/{repo}/actions/runs/$run" --jq '[.head_sha,.head_branch,.event,.path]|join(" ")')" = "$sha main push .github/workflows/docker-publish.yml"
test "$(gh api "repos/{owner}/{repo}/actions/runs/$run" --jq .conclusion)" = success
git diff --exit-code HEAD -- release android/sign.sh
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
mkdir -p "$tmp"/{bin,android}
cp android/sign.sh "$tmp/android/"
for api in 26 35; do
  if [[ -n ${CI_APKS:-} ]]; then
    cp "$CI_APKS/$api/formlab-unsigned.apk" "$tmp/bin/"
  else
    gh run download "$run" -n "unsigned-$api" -D "$tmp/bin"
  fi
  (
    cd "$tmp"
    ./android/sign.sh
    zstd -q --long=27 --patch-from=bin/formlab-unsigned.apk bin/formlab-release.apk -o "$api.zst"
    test "$(stat -c%s "$api.zst")" -lt 1048576
    sha256sum bin/formlab-unsigned.apk bin/formlab-release.apk > "$api.sha256"
  )
  ./release/verify.sh "$tmp/bin/formlab-release.apk" "$api" "${tag#v}"
  if [[ -n ${SIGNED_OUT:-} ]]; then
    mkdir -p "$SIGNED_OUT"
    suffix=release
    if [[ $api = 26 ]]; then suffix=Android8; fi
    cp "$tmp/bin/formlab-release.apk" "$SIGNED_OUT/Formlab-${tag#v}-$suffix.apk"
  fi
  rm "$tmp"/bin/*.apk
done
if [[ -n ${CI_APKS:-} ]]; then
  cp "$CI_APKS/bundle/formlab-unsigned.aab" "$tmp/bin/"
else
  gh run download "$run" -n unsigned-bundle -D "$tmp/bin"
fi
./release/bundle.sh sign "$tmp/bin"
./release/bundle.sh verify "$tmp/bin"
(
  cd "$tmp"
  zstd -q --long=27 --patch-from=bin/formlab-unsigned.aab bin/formlab-release.aab -o play.zst
  test "$(stat -c%s play.zst)" -lt 8388608
  sha256sum bin/formlab-unsigned.aab bin/formlab-release.aab > play.sha256
)
if [[ -n ${SIGNED_OUT:-} ]]; then
  cp "$tmp/bin/formlab-release.aab" "$SIGNED_OUT/Formlab-${tag#v}-play.aab"
fi
echo "$run" > "$tmp/run"
tree=$(
  for file in run 26.zst 35.zst 26.sha256 35.sha256 play.sha256 play.zst; do
    printf '100644 blob %s\t%s\n' "$(git hash-object -w "$tmp/$file")" "$file"
  done | git mktree
)
bundle=$(git commit-tree "$tree" -m "Public APK signing deltas for $tag from CI run $run")
git push --atomic origin "$bundle:refs/heads/apk-signatures/$tag" "$sha:refs/tags/$tag"
