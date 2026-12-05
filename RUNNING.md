# Running the app

## Cheat sheet

```bash
./run.sh                      # backend :8200 + frontend :6400
./tunnel.sh                   # second terminal, only if you need a remote camera
```

| Want to | Go to |
|---|---|
| Broadcast from this Mac | http://localhost:6400/ |
| Watch on this Mac | http://localhost:6400/view.html |
| Watch, no frontend running | http://localhost:8200/ |
| Watch from another device on the wifi | `http://<this-mac-ip>:6400/view.html` |
| Broadcast from another device | the HTTPS link `./tunnel.sh` prints |

This Mac's IP: `ipconfig getifaddr en0`.

Stop everything:

```bash
pkill -f "uvicorn main:app"; pkill -f vite; pkill -f "cloudflared tunnel"
```

Rule of thumb: **prefer the IP, reach for the tunnel only when a camera needs
HTTPS.** The tunnel is roughly 40x slower per round trip.

## Do I need the tunnel?

Only to use the **camera from a device that isn't this Mac**.

`getUserMedia` refuses to hand over a camera unless the page is in a *secure
context*. `https://` counts. So does `http://localhost` — browsers exempt it,
since nothing is crossing a network. `http://192.168.1.234` does **not**, which
is why the broadcast page fails on your phone but works on your laptop.

The tunnel's whole job is to put an `https://` in front of the app. Nothing
else depends on it.

| What you're doing | Command | Camera? |
|---|---|---|
| Broadcasting from this Mac | `./run.sh` | works (localhost) |
| Watching on your phone / another laptop | `./run.sh` | n/a — watching needs no camera |
| Broadcasting from your phone, or sharing with someone off your wifi | `./run.sh` + `./tunnel.sh` | works (https) |

So: day to day, skip it. Reach for it when you want to go live from your phone
or hand the link to someone else.

## Start

```bash
./run.sh
```

Backend on `:8200`, frontend on `:6400`. `Ctrl-C` stops both — the script kills
the backend on exit.

- Broadcast — http://localhost:6400/
- Watch — http://localhost:6400/view.html
- Watch on the backend — http://localhost:8200/

That last one is served by FastAPI itself, so it works even with the frontend
stopped. Handy for checking the stream is really arriving. Broadcasting still
needs the frontend.

From another device on your wifi, swap `localhost` for this Mac's IP
(`ipconfig getifaddr en0`). Watching works; broadcasting won't, per above.

## Ports

The app runs on **6400** (frontend) and **8200** (backend), chosen to stay clear
of ports this machine already uses for other projects:

```
1025 1125 5173 5500 5550 5600 5700 5800 5900
6100 6200 6300 7474 7687 8000 8025 8080 8100
9000 11434 27017
```

Vite uses `strictPort`, so it fails loudly on a clash rather than quietly
drifting onto a neighbouring port. To change either:

```bash
FRONTEND_PORT=6500 BACKEND_PORT=8300 ./run.sh
```

`tunnel.sh` reads `FRONTEND_PORT` too.

## The tunnel

Needed only to use a **camera from a device that isn't this Mac**. Watching
never needs it. Broadcasting from this Mac never needs it either.

Second terminal, with `run.sh` already going:

```bash
./tunnel.sh
```

It waits for Cloudflare, then prints the two links:

```
  Broadcast   https://they-server-having-correctly.trycloudflare.com/
  Watch       https://they-server-having-correctly.trycloudflare.com/view.html
```

That one hostname serves the whole app. Vite proxies `/api` and `/ws` to the
backend, so there is nothing else to expose and no config to touch — the pages
build their WebSocket URL from `location.host`, which is why the same code works
on localhost, on the LAN, and here.

`Ctrl-C` closes the tunnel. The app keeps running locally.

### The URL changes every run

Expected. These are *quick tunnels* — no account, no registration, a random
hostname assigned at startup and released at shutdown. Restart `tunnel.sh` and
you get a different one:

```
run 1   https://latest-shift-patterns-competitive.trycloudflare.com
run 2   https://they-server-having-correctly.trycloudflare.com
```

So the routine each session is: start the tunnel, copy the link it prints, send
that. Anything you shared earlier is dead. Don't put one in a doc, a README, or
a calendar invite — it will not be there when someone clicks it.

### It is public while it is open

No password, no allowlist. Anyone holding the link can watch **or** broadcast,
from anywhere. That is the trade for not configuring anything. Close it when
you're done:

```bash
pkill -f "cloudflared tunnel"
```

## A stable URL

Only if the rotating hostname becomes a nuisance. Requires a domain whose DNS
is on Cloudflare — without one this route is closed, and the LAN or a quick
tunnel are your options.

```bash
cloudflared tunnel login
cloudflared tunnel create webcam
cloudflared tunnel route dns webcam webcam.yourdomain.com
cloudflared tunnel run --url http://localhost:6400 webcam
```

The name is registered to your account, so `webcam.yourdomain.com` resolves to
the same tunnel after every restart and reboot. Add that hostname to
`allowedHosts` in `frontend/vite.config.ts` alongside `.trycloudflare.com`.

## If it feels laggy

Measured round trip to `/api/status` from this Mac:

```
LAN      ~3ms
tunnel   ~90-220ms
```

Every chunk crosses that twice — up to the Mac, back down to each viewer — so
the tunnel is usually what you are feeling.

**Use the LAN IP when both machines are on the same wifi.** The tunnel is only
required for a camera on another device; watching never needs it. Switching a
viewer from the tunnel link to `http://192.168.1.234:6400/view.html` is the
single biggest win available.

The app is tuned for low latency over raw quality: 200ms chunks, 960x540 at
24fps, 1.2 Mbps, and viewers snap to the live edge once they drift 0.6s. If you
would rather have the picture than the speed, raise them in
`frontend/src/broadcast.ts` — latency rises roughly with the chunk size.

Chunk size sets the floor. A viewer cannot see a frame until the chunk holding
it is closed, so 200ms chunks mean at least 200ms of lag before the network is
even involved.

## When something's off

**Camera permission denied on localhost** — Chrome remembers a refusal per
site. Click the icon at the left of the address bar, reset the camera
permission, reload.

**Viewer says "reconnecting…" forever** — the backend isn't up. Check
`curl localhost:8200/api/status`; if nothing answers, `run.sh` died — look at
its output.

**Viewer stays black while the broadcaster shows "live"** — usually Safari,
which can't play webm through MediaSource. Use Chrome. If you're already in
Chrome, reload the viewer: it only starts playing from the webm header, so a
viewer that connected mid-stream before the server had one has nothing to show.

**Vite says "Blocked request … not allowed"** — a host that isn't in
`allowedHosts` in `frontend/vite.config.ts`. `.trycloudflare.com` is already
listed; add your own domain if you set up a named tunnel.

**`tunnel.sh` says "failed to parse quick Tunnel ID: invalid UUID length: 0"**
— Cloudflare refused to hand out a hostname, usually after several quick
tunnels in a row. Nothing is wrong on your side. Wait a minute and run it
again.

**Port already in use** — an old run is still alive:
`pkill -f "uvicorn main:app"; pkill -f vite`

## Where the recordings go

Every broadcast is written to `backend/recordings/<timestamp>.webm`, including
the throwaway tests. Nothing prunes them, so clear it out now and then.
