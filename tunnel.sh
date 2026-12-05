#!/usr/bin/env bash
# Public HTTPS URL for the app (needed for camera access off this machine).
# Run ./run.sh first, then this in a second terminal.
set -e
exec cloudflared tunnel --url "http://localhost:${FRONTEND_PORT:-6400}"
