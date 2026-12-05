# Webcam stream

Browser webcam → FastAPI over WebSocket → live viewers. One-way broadcast,
roughly 0.3-0.8s behind on a LAN, more through a tunnel. Every broadcast is
also saved to `backend/recordings/`.

## How it works

| Piece | Role |
|---|---|
| `getUserMedia` + `MediaRecorder` | camera → webm chunks every 200ms |
| `WS /ws/broadcast` | chunks up; server appends them to a `.webm` file |
| `WS /ws/view` | server sends each new viewer the webm header, then live chunks |
| `MediaSource` | viewer appends chunks and seeks to the live edge |
| question frames | interviewer's current question is relayed to viewers as JSON |
| `GET /` | backend serves its own viewer page, so `:8200` is watchable alone |

Vite proxies `/api` and `/ws` to the backend, so the whole app is same-origin
and a single tunnel covers it.

## Run

```bash
cd backend && python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
cd ../frontend && npm install
cd .. && ./run.sh
```

- Broadcast: http://localhost:6400/
- Watch: http://localhost:6400/view.html
- Watch (straight from the backend, no frontend): http://localhost:8200/

On the LAN, swap `localhost` for the machine's IP. Watching works over plain
http; **broadcasting does not** — `getUserMedia` needs a secure context, and
only `localhost` is exempt. For that, run `./tunnel.sh` in a second terminal
and use the HTTPS URL it prints.

## The questions

The interview script lives in [`frontend/src/questions.ts`](frontend/src/questions.ts)
— edit that array and reload. The record page shows the current question with a
per-question timer, Previous/Next, and a clickable list; whichever question is
up is pushed to every viewer, including ones who join mid-interview.

See [RUNNING.md](RUNNING.md) for day-to-day use, the tunnel, and troubleshooting.

## Limits

- Chrome/Edge only. Safari has no MediaSource support for webm.
- One broadcast at a time — a second broadcaster replaces the first.
- No auth. Anyone with the URL can watch or broadcast.
