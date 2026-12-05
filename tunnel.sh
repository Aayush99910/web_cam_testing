#!/usr/bin/env bash
# Public HTTPS URL for the app — needed to use a camera from any device that
# isn't this Mac. Run ./run.sh first, then this in a second terminal.
#
# The URL is different every run. Quick tunnels are disposable by design.
set -e
cd "$(dirname "$0")"

PORT="${FRONTEND_PORT:-6400}"
LOG="$(mktemp -t webcam-tunnel)"

cloudflared tunnel --url "http://localhost:$PORT" > "$LOG" 2>&1 &
PID=$!
trap 'kill $PID 2>/dev/null; rm -f "$LOG"' EXIT

printf 'starting tunnel'
for _ in $(seq 1 40); do
  URL=$(grep -oE 'https://[a-z0-9-]+\.trycloudflare\.com' "$LOG" | head -1 || true)
  [ -n "$URL" ] && break
  printf '.'
  sleep 1
done
echo

if [ -z "$URL" ]; then
  echo "tunnel failed to start:" >&2
  tail -20 "$LOG" >&2
  exit 1
fi

cat <<EOF

  Broadcast   $URL/
  Watch       $URL/view.html

  This link is public and unauthenticated — anyone with it can watch or
  broadcast. Ctrl-C to close the tunnel. The app keeps running locally.

EOF

wait $PID
