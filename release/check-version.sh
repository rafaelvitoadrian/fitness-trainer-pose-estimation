#!/usr/bin/env bash
set -euo pipefail
version=$(awk -F"'" '/^[[:space:]]*versionName / {print $2}' android/app/build.gradle)
grep -Exq "candidate|stable" release/channel
[[ "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]
test "${1:-v$version}" = "v$version"
grep -Fq "estimation:v$version}" deploy/compose.yaml
for part in server web; do grep -Fqx "    image: ghcr.io/rafaelvitoadrian/fitness-trainer-pose-estimation:$part-v$version" deploy/split.yaml; done
for suffix in release Android8; do
  for file in README.md deploy/README.md release/Checklist.md; do grep -Fq "Formlab-$version-$suffix.apk" "$file"; done
done
echo "$version"
