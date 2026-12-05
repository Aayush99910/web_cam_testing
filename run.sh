#!/usr/bin/env bash
# Starts backend + frontend on all interfaces.
# Ports avoid the machine's reserved list; override with env vars if needed.
set -e
cd "$(dirname "$0")"

BACKEND_PORT="${BACKEND_PORT:-8200}"
FRONTEND_PORT="${FRONTEND_PORT:-6400}"

backend/.venv/bin/uvicorn main:app --app-dir backend --host 0.0.0.0 --port "$BACKEND_PORT" &
BACK=$!
trap 'kill $BACK 2>/dev/null' EXIT

export FRONTEND_PORT BACKEND_ORIGIN="http://localhost:$BACKEND_PORT"
cd frontend && npm run dev -- --host
