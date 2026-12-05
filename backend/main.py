import asyncio
import json
from datetime import datetime
from pathlib import Path

from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse

STATIC = Path(__file__).parent / "static"
RECORDINGS = Path(__file__).parent / "recordings"
RECORDINGS.mkdir(exist_ok=True)

app = FastAPI(title="Webcam Stream")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


class Hub:
    """One live broadcast: keeps the webm init segment and fans chunks out to viewers."""

    def __init__(self) -> None:
        self.header: bytes | None = None
        self.mime: str = "video/webm;codecs=vp8,opus"
        self.live: bool = False
        self.viewers: set[WebSocket] = set()
        self.question: dict | None = None  # what the interviewer is asking now
        self.lock = asyncio.Lock()

    async def start(self, mime: str) -> None:
        self.header = None
        self.mime = mime
        self.live = True
        await self.notify({"type": "live", "mime": mime})

    async def set_question(self, question: dict) -> None:
        self.question = question
        await self.notify({"type": "question", **question})

    async def stop(self) -> None:
        self.live = False
        self.header = None
        self.question = None
        await self.notify({"type": "offline"})

    async def add_viewer(self, ws: WebSocket) -> None:
        async with self.lock:
            self.viewers.add(ws)
        if self.live:
            await ws.send_json({"type": "live", "mime": self.mime})
            if self.question:
                await ws.send_json({"type": "question", **self.question})
            if self.header:
                await ws.send_bytes(self.header)
        else:
            await ws.send_json({"type": "offline"})

    async def remove_viewer(self, ws: WebSocket) -> None:
        async with self.lock:
            self.viewers.discard(ws)

    async def broadcast(self, chunk: bytes) -> None:
        if self.header is None:
            self.header = chunk  # first chunk carries the EBML header
        dead = []
        for ws in list(self.viewers):
            try:
                await ws.send_bytes(chunk)
            except Exception:
                dead.append(ws)
        for ws in dead:
            await self.remove_viewer(ws)

    async def notify(self, msg: dict) -> None:
        for ws in list(self.viewers):
            try:
                await ws.send_json(msg)
            except Exception:
                await self.remove_viewer(ws)


hub = Hub()


@app.get("/")
async def watch():
    """Watch the live stream straight from the backend, no frontend required."""
    return FileResponse(STATIC / "watch.html")


@app.get("/api/status")
async def status():
    return {
        "live": hub.live,
        "viewers": len(hub.viewers),
        "mime": hub.mime,
        "question": hub.question,
    }


@app.websocket("/ws/broadcast")
async def ws_broadcast(ws: WebSocket):
    await ws.accept()
    mime = ws.query_params.get("mime", "video/webm;codecs=vp8,opus")
    path = RECORDINGS / f"{datetime.now():%Y%m%d-%H%M%S}.webm"
    f = path.open("wb")
    await hub.start(mime)
    try:
        while True:
            msg = await ws.receive()
            if msg["type"] == "websocket.disconnect":
                break
            data = msg.get("bytes")
            if data:
                f.write(data)
                await hub.broadcast(data)
                continue

            text = msg.get("text")
            if text:
                try:
                    payload = json.loads(text)
                except json.JSONDecodeError:
                    continue
                if payload.get("type") == "question":
                    await hub.set_question(
                        {
                            "index": payload.get("index", 0),
                            "total": payload.get("total", 0),
                            "text": payload.get("text", ""),
                        }
                    )
    except WebSocketDisconnect:
        pass
    finally:
        f.close()
        await hub.stop()
        print(f"saved {path} ({path.stat().st_size} bytes)")


@app.websocket("/ws/view")
async def ws_view(ws: WebSocket):
    await ws.accept()
    await hub.add_viewer(ws)
    try:
        while True:
            await ws.receive_text()  # keepalive / ignored
    except WebSocketDisconnect:
        pass
    finally:
        await hub.remove_viewer(ws)
