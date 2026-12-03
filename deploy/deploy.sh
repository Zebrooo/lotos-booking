#!/usr/bin/env bash
# Выкладка стенда на сервер: ./deploy/deploy.sh user@host [ключ.pem] [домен]
# Копирует исходники в /opt/lotos, при первом запуске создаёт deploy/.env
# со случайными секретами, собирает образ на сервере и поднимает docker compose.
set -euo pipefail
TARGET="${1:?укажите user@host}"
KEY="${2:-}"
DOMAIN_ARG="${3:-}"
SSH=(ssh -o StrictHostKeyChecking=accept-new ${KEY:+-i "$KEY"} "$TARGET")
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DIR=/opt/lotos

"${SSH[@]}" "if [ \$(id -u) = 0 ]; then mkdir -p $DIR; else sudo mkdir -p $DIR && sudo chown \$(id -u):\$(id -g) $DIR; fi && docker compose version >/dev/null" \
  || { echo "На сервере нужен Docker с плагином compose"; exit 1; }

rsync -az --delete -e "ssh -o StrictHostKeyChecking=accept-new ${KEY:+-i $KEY}" \
  --exclude node_modules --exclude .next --exclude .git --exclude '.env' --exclude '.env.*' --include '.env.example' \
  --exclude docs --exclude tests --exclude 'deploy/.env' \
  "$ROOT/" "$TARGET:$DIR/"

"${SSH[@]}" "DOMAIN_ARG='$DOMAIN_ARG' bash -s" <<'REMOTE'
set -euo pipefail
cd /opt/lotos/deploy
if [ ! -f .env ]; then
  IP=$(curl -fsS https://ifconfig.me || hostname -I | awk '{print $1}')
  DOMAIN=${DOMAIN_ARG:-$(echo "$IP" | tr . -).sslip.io}
  rnd() { openssl rand -hex 24; }
  cat > .env <<ENV
APP_MODE=demo
DOMAIN=$DOMAIN
PRIMARY_HOST=$DOMAIN
SITE_URL=https://$DOMAIN
POSTGRES_PASSWORD=$(rnd)
SMS_CODE_PEPPER=$(rnd)
FAKE_PAYMENT_SECRET=$(rnd)
JOBS_INTERVAL_MS=30000
ENV
  chmod 600 .env
fi
docker compose --env-file .env up -d --build
# Демо-данные: при первом запуске наполняем, дальше — раз в сутки пересоздаём.
if grep -q '^APP_MODE=demo' .env; then
  docker compose --env-file .env run --rm migrate node scripts/seed-demo-v2.ts
  # 23:00 UTC = 04:00 по Челябинску (часы сервера — в UTC). Пустой crontab — не ошибка.
  CRON_LINE="0 23 * * * cd /opt/lotos/deploy && docker compose --env-file .env run --rm migrate node scripts/demo-reset.ts >> /opt/lotos/demo-reset.log 2>&1 # lotos demo-reset"
  EXISTING=$(crontab -l 2>/dev/null | grep -v 'lotos demo-reset' || true)
  printf '%s\n%s\n' "$EXISTING" "$CRON_LINE" | sed '/^$/d' | crontab -
fi
docker compose --env-file .env ps
grep '^SITE_URL=' .env
REMOTE
