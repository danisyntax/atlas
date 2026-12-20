#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

if [ -x backend/.venv/bin/python ]; then
  exec backend/.venv/bin/python scripts/start.py "$@"
fi
exec uv run --no-project --python 3.12 scripts/start.py "$@"
