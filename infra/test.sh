#!/usr/bin/env bash
# Tests a deployment end to end on local Docker: startup, HTTPS, WebSocket and rollback to the
# previous version. Usage: infra/test.sh IMAGE, where the image has APP_VERSION=test.
set -euo pipefail

image=${1:?Usage: test.sh IMAGE}
registry=localhost:5000
dir=$(mktemp -d)
# Its own ports, because 443 is sometimes taken on CI machines.
export COMPOSE_PROJECT_NAME=damn-test WAIT=60 HTTP_PORT=18080 HTTPS_PORT=18443
site=https://localhost:$HTTPS_PORT

cleanup() {
  [ $? = 0 ] || sudo -n ss -ltnp || true
  (cd "$dir" && IMAGE=x docker compose down -v --remove-orphans) || true
  docker rm -f damn-test-registry > /dev/null || true
  rm -rf "$dir"
}
trap cleanup EXIT

cp -r "$(dirname "$0")"/{compose.yml,caddy,deploy.sh} "$dir"
printf 'DOMAIN=localhost\nPOSTGRES_PASSWORD=test\n' > "$dir/.env"

docker run -d --name damn-test-registry -p 5000:5000 registry:2
curl -fsS --retry 10 --retry-all-errors --retry-delay 1 "http://$registry/v2/" > /dev/null
docker tag "$image" "$registry/damn:good"
printf 'FROM %s\nCMD ["false"]\n' "$image" | docker build -t "$registry/damn:broken" -
docker push -q "$registry/damn:good"
docker push -q "$registry/damn:broken"

check_health() {
  curl -kfsS --retry 10 --retry-all-errors --retry-delay 1 "$site/health" | grep '"version":"test"'
}

echo '== Good version'
"$dir/deploy.sh" "$registry/damn:good"
check_health

echo '== Migrations ran'
(cd "$dir" && IMAGE=x docker compose exec -T db psql -U damn -d damn -tAc \
  'select name from schema_migrations') | grep '^001-'

echo '== WebSocket through Caddy'
status=$(curl -ks --http1.1 --max-time 3 -o /dev/null -w '%{http_code}' "$site/ws" \
  -H 'Connection: Upgrade' -H 'Upgrade: websocket' \
  -H 'Sec-WebSocket-Version: 13' -H 'Sec-WebSocket-Key: dGVzdHRlc3R0ZXN0dGVzdA==' || true)
[ "$status" = 101 ] || { echo "Expected 101, got $status"; exit 1; }

echo '== Registration'
curl -kfsS -D - "$site/api/register" -H 'Content-Type: application/json' \
  -d '{"email":"test@example.com","nickname":"test","password":"correct horse"}' |
  grep -i '^set-cookie: __Host-session='

echo '== Broken version must roll back'
if "$dir/deploy.sh" "$registry/damn:broken"; then
  echo 'The broken version was reported as deployed'
  exit 1
fi
check_health
[ "$(cat "$dir/.image")" = "$registry/damn:good" ]
echo 'Deployment works.'
