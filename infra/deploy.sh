#!/usr/bin/env bash
# Uruchamia na serwerze podany obraz. Jeśli nowa wersja nie wstanie, przywraca poprzednią.
set -euo pipefail
cd "$(dirname "$0")"

new=${1:?Użycie: deploy.sh OBRAZ}
previous=$(cat .image 2>/dev/null || true)

start() { IMAGE=$1 docker compose up -d --wait --wait-timeout "${WAIT:-120}" --remove-orphans; }

docker pull "$new"
if start "$new"; then
  echo "$new" > .image
  IMAGE=$new docker compose exec -T caddy caddy reload --config /etc/caddy/Caddyfile
  docker image prune -f > /dev/null
  echo "Wdrożono $new"
  exit 0
fi

echo "Nowa wersja nie wstała:" >&2
IMAGE=$new docker compose logs --tail 50 app >&2 || true
if [ -n "$previous" ]; then
  start "$previous"
  echo "Przywrócono $previous" >&2
fi
exit 1
