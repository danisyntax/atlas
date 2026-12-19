#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

if [ ! -d backend/.venv ]; then
  echo "→ Installing backend dependencies…"
  (cd backend && uv sync)
fi

if [ ! -f frontend/dist/index.html ]; then
  echo "→ Building frontend…"
  (cd frontend && { [ -d node_modules ] || npm install; } && npm run build)
fi

HOST="${ATLAS_HOST:-127.0.0.1}"
PORT="${PORT:-8000}"
echo "Atlas → http://${HOST}:${PORT}"
cd backend
exec .venv/bin/uvicorn app.main:app --host "$HOST" --port "$PORT"
