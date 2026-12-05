#!/usr/bin/env bash
# Starts backend + frontend on all interfaces.
set -e
cd "$(dirname "$0")"
backend/.venv/bin/uvicorn main:app --app-dir backend --host 0.0.0.0 --port 8000 &
BACK=$!
trap 'kill $BACK 2>/dev/null' EXIT
cd frontend && npm run dev -- --host
