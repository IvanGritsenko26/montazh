#!/usr/bin/env bash
# Установка «Монтажа» на чистый VPS (Ubuntu 22.04+) одной командой:
#   bash deploy/install.sh xn--52-hmch.xn--p1ai
# Ставит Docker, создаёт .env со случайными паролями (если его нет) и запускает сайт с HTTPS.
# Повторный запуск безопасен: обновляет код и пересобирает, .env не трогает.
set -euo pipefail

DOMAIN="${1:-}"
cd "$(dirname "$0")/.."

if [ "$(id -u)" -ne 0 ]; then echo "Запустите от root"; exit 1; fi

if ! command -v docker >/dev/null 2>&1; then
  echo "== Ставлю Docker"
  curl -fsSL https://get.docker.com | sh
fi

# Сборке сайта на 2 ГБ памяти нужен запас — добавляем файл подкачки 2 ГБ, если его нет
if [ "$(swapon --show | wc -l)" -eq 0 ] && [ ! -f /swapfile ]; then
  echo "== Добавляю файл подкачки"
  fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile >/dev/null && swapon /swapfile
  echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

if [ ! -f .env ]; then
  if [ -z "$DOMAIN" ]; then echo "Укажите домен: bash deploy/install.sh ваш-домен"; exit 1; fi
  echo "== Создаю .env"
  cp .env.example .env
  sed -i "s|^DOMAIN=.*|DOMAIN=${DOMAIN}|" .env
  sed -i "s|^POSTGRES_PASSWORD=.*|POSTGRES_PASSWORD=$(openssl rand -hex 16)|" .env
  sed -i "s|^JWT_SECRET=.*|JWT_SECRET=$(openssl rand -hex 32)|" .env
  chmod 600 .env
fi

if [ -d .git ]; then git pull --ff-only || true; fi

echo "== Собираю и запускаю (первый раз 5–10 минут)"
docker compose up -d --build

DOMAIN_SET="$(grep '^DOMAIN=' .env | cut -d= -f2)"
echo
echo "Готово. Сайт: https://${DOMAIN_SET}"
echo "Сертификат HTTPS выпускается сам за 1–2 минуты после того, как домен смотрит на этот сервер."
echo "Ключи оплаты и реквизиты: nano $(pwd)/.env, затем: docker compose up -d --build"
