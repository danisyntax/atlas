#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

if [ ! -d backend/.venv ]; then (cd backend && uv sync); fi
if [ ! -d frontend/node_modules ]; then (cd frontend && npm install); fi

cleanup() {
  [ -n "${API_PID:-}" ] && kill "$API_PID" 2>/dev/null || true
}
trap cleanup EXIT

(cd backend && .venv/bin/uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload) &
API_PID=$!
cd frontend
npm run dev -- --host 127.0.0.1
