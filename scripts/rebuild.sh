#!/usr/bin/env bash
#
# Останавливает контейнеры проекта, пересобирает образ и запускает всё заново.
#
# Использование:
#   ./scripts/rebuild.sh             — обычная пересборка (с кешем)
#   ./scripts/rebuild.sh --no-cache  — полная пересборка без кеша
set -euo pipefail

cd "$(dirname "$0")/.."

BUILD_ARGS=()
if [[ "${1:-}" == "--no-cache" ]]; then
  BUILD_ARGS+=(--no-cache)
fi

if [[ ! -f .env ]]; then
  echo "Ошибка: нет файла .env — скопируйте .env.example в .env и заполните его." >&2
  exit 1
fi

echo "==> Останавливаю контейнеры..."
docker compose down

echo "==> Собираю образ..."
docker compose build "${BUILD_ARGS[@]+"${BUILD_ARGS[@]}"}"

echo "==> Запускаю контейнеры..."
docker compose up -d

echo "==> Готово. Статус:"
docker compose ps
