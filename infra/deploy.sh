#!/usr/bin/env bash
# Runs the given image on the server. If the new version fails to start, restores the previous one.
set -euo pipefail
cd "$(dirname "$0")"

new=${1:?Usage: deploy.sh IMAGE}
previous=$(cat .image 2>/dev/null || true)

start() { IMAGE=$1 docker compose up -d --wait --wait-timeout "${WAIT:-120}" --remove-orphans; }

docker pull "$new"
if start "$new"; then
  echo "$new" > .image
  IMAGE=$new docker compose exec -T caddy caddy reload --config /etc/caddy/Caddyfile
  docker image prune -f > /dev/null
  echo "Deployed $new"
  exit 0
fi

echo "The new version failed to start:" >&2
IMAGE=$new docker compose logs --tail 50 app >&2 || true
if [ -n "$previous" ]; then
  start "$previous"
  echo "Restored $previous" >&2
fi
exit 1
