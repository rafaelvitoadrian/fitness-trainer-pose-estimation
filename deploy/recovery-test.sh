#!/usr/bin/env bash
# Run only against fresh disposable Compose projects. Never read user .env files.
set -euo pipefail
umask 077
version=${1:?version}
arch=${2:?architecture}
root=$(realpath "${3:-deploy}")
[[ "$version" =~ ^v[0-9]+\.[0-9]+\.[0-9]+$ && "$arch" =~ ^(amd64|arm64)$ ]]
image=ghcr.io/rafaelvitoadrian/fitness-trainer-pose-estimation
previous=v1.15.0
unset FORMLAB_IMAGE COMPOSE_FILE COMPOSE_PROJECT_NAME
export FORM_DOMAIN=localhost FORMLAB_SYNC_KEY=$(openssl rand -hex 32)
# Stage dependencies for the test before exercising pull-free installs.
docker pull caddy:2-alpine
for prefix in '' server- web-; do
  docker pull "$image:$prefix$previous"
  test "$(docker image inspect "$image:$prefix$version" --format '{{.Architecture}}')" = "$arch"
done
scratch=$(mktemp -d)
trap 'rm -rf "$scratch"' EXIT
for mode in combined split; do (
  cd "$scratch"
  name="formlabqa$(openssl rand -hex 8)"
  volume="${name}_workouts"
  cp "$root"/{Caddyfile,compose.yaml,split.yaml} .
  spec=(-f compose.yaml)
  [[ "$mode" == split ]] && spec+=(-f split.yaml)
  cat >ports.yaml <<'YAML'
services:
  https:
    ports: !override
      - "127.0.0.1::443"
YAML
  spec+=(-f ports.yaml)
  touch isolated.env
  stack(){ docker compose --env-file isolated.env -p "$name" "${spec[@]}" "$@"; }
  if docker volume inspect "$volume" >/dev/null 2>&1;then exit 1;fi
  trap 'stack down -v --remove-orphans >/dev/null' EXIT
  use_version(){
    sed -i "s/$version/$1/g" compose.yaml split.yaml
    stack config --images
    stack up -d --pull never
    port=$(stack port https 443 | cut -d: -f2)
    local valid=false
    for _ in {1..30}; do
      if stack cp https:/data/caddy/pki/authorities/local/root.crt ./qa.crt >/dev/null 2>&1 && get /health >health.json 2>/dev/null;then valid=true;break;fi
      sleep 1
    done
    if [[ "$valid" != true ]];then stack logs --tail=12;exit 1;fi
    grep -q '"ok"' health.json
    stack exec -T https caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile
    for path in / /sw.js /engine.wasm /pose.task /pose-full.task /pose-heavy.task;do
      get "$path" >asset
      test -s asset
      if [[ "$path" == *.task || "$path" == /engine.wasm ]];then test "$(wc -c <asset)" -gt 1000000;fi
    done
  }
  get(){ curl --max-time 20 --silent --show-error --fail --noproxy '*' --cacert ./qa.crt --resolve "localhost:$port:127.0.0.1" "https://localhost:$port$1" "${@:2}"; }
  session(){ get /api/sessions/1-2-3-4 -H "Authorization: Bearer $FORMLAB_SYNC_KEY" "$@"; }
  record='{"id":"1-2-3-4","updated":100,"exercise":"squat","date":99,"kg":15,"duration":1,"width":720,"ratio":1.5,"frames":[{"t":0,"p":[]}]}'
  use_version "$previous"
  session -H "Content-Type: application/json" -X PUT --data "$record"
  session >before.json
  grep -q '"kg":15' before.json
  stack stop formlab
  docker run --rm --pull=never -v "$volume:/from:ro" --entrypoint tar caddy:2-alpine -C /from -cf - . >data.tar
  stack down
  cp "$root"/{compose.yaml,split.yaml} .
  use_version "$version"
  session >after.json
  cmp before.json after.json
  session -H "Content-Type: application/json" -X PUT --data "$(echo "$record"|sed 's/100/101/;s/"kg":15/"kg":30/')"
  session >changed.json
  grep -q '"kg":30' changed.json
  # Simulate a bad update: the API cannot load its journal.
  stack stop formlab
  docker run --rm --pull=never -v "$volume:/data" --entrypoint sh caddy:2-alpine -ec 'echo broken >/data/sessions/1-2-3-4.json'
  stack start formlab
  failed=false
  for _ in {1..20}; do
    if get /health >/dev/null 2>&1 && ! session >/dev/null 2>&1;then failed=true;break;fi
    sleep 1
  done
  test "$failed" = true
  stack down
  test "$(docker volume inspect "$volume" --format '{{index .Labels "com.docker.compose.project"}}')" = "$name"
  docker run --rm -i --pull=never -v "$volume:/restore" --entrypoint sh caddy:2-alpine -ec 'cd /restore && rm -rf ./sessions && tar xpf -' <data.tar
  use_version "$previous"
  session >restored.json
  cmp before.json restored.json
  echo "PASS $arch $mode HTTPS assets sync corruption rollback $previous"
); done
