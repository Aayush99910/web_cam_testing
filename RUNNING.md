# Running the app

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

Backend on `:8000`, frontend on `:5173`. `Ctrl-C` stops both — the script kills
the backend on exit.

- Broadcast — http://localhost:5173/
- Watch — http://localhost:5173/view.html
- Watch on the backend — http://localhost:8000/

That last one is served by FastAPI itself, so it works even with the frontend
stopped. Handy for checking the stream is really arriving. Broadcasting still
needs the frontend.

From another device on your wifi, swap `localhost` for this Mac's IP
(`ipconfig getifaddr en0`). Watching works; broadcasting won't, per above.

## Adding the tunnel

Second terminal, with `run.sh` already going:

```bash
./tunnel.sh
```

It prints a URL like `https://newspapers-walking-nursery-russia.trycloudflare.com`.
That one address serves the whole app — Vite proxies `/api` and `/ws` to the
backend, so there's nothing else to expose and no config to change.

Two catches:

- **The URL is new every run.** Quick tunnels are disposable. If you need one
  that survives a restart, see below.
- **It's public and unauthenticated.** Anyone with the link can watch *or*
  broadcast. Close the tunnel when you're done.

`Ctrl-C` ends it. The app keeps running on localhost.

## A stable URL

Worth doing only if you're tired of pasting a new link. Needs a domain on
Cloudflare.

```bash
cloudflared tunnel login
cloudflared tunnel create webcam
cloudflared tunnel route dns webcam webcam.yourdomain.com
cloudflared tunnel run --url http://localhost:5173 webcam
```

The name stays put across restarts, so `webcam.yourdomain.com` always works.

## When something's off

**Camera permission denied on localhost** — Chrome remembers a refusal per
site. Click the icon at the left of the address bar, reset the camera
permission, reload.

**Viewer says "reconnecting…" forever** — the backend isn't up. Check
`curl localhost:8000/api/status`; if nothing answers, `run.sh` died — look at
its output.

**Viewer stays black while the broadcaster shows "live"** — usually Safari,
which can't play webm through MediaSource. Use Chrome. If you're already in
Chrome, reload the viewer: it only starts playing from the webm header, so a
viewer that connected mid-stream before the server had one has nothing to show.

**Vite says "Blocked request … not allowed"** — a host that isn't in
`allowedHosts` in `frontend/vite.config.ts`. `.trycloudflare.com` is already
listed; add your own domain if you set up a named tunnel.

**Port already in use** — an old run is still alive:
`pkill -f "uvicorn main:app"; pkill -f vite`

## Where the recordings go

Every broadcast is written to `backend/recordings/<timestamp>.webm`, including
the throwaway tests. Nothing prunes them, so clear it out now and then.
