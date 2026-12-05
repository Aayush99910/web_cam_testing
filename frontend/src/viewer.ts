import { WS_BASE, MIME } from "./config";

const player = document.getElementById("player") as HTMLVideoElement;
const status = document.getElementById("status") as HTMLSpanElement;
const questionEl = document.getElementById("question") as HTMLParagraphElement;
const counterEl = document.getElementById("counter") as HTMLSpanElement;

function setStatus(text: string, live = false) {
  status.textContent = text;
  status.classList.toggle("live", live);
}

let mediaSource: MediaSource | null = null;
let buffer: SourceBuffer | null = null;
const queue: ArrayBuffer[] = [];

function flush() {
  if (!buffer || buffer.updating || queue.length === 0) return;
  try {
    buffer.appendBuffer(queue.shift()!);
  } catch (err) {
    console.error("append failed", err);
  }
}

function openPlayer(mime: string) {
  queue.length = 0;
  mediaSource = new MediaSource();
  player.src = URL.createObjectURL(mediaSource);
  mediaSource.addEventListener("sourceopen", () => {
    buffer = mediaSource!.addSourceBuffer(mime);
    buffer.mode = "sequence"; // late joiners start at 0
    buffer.addEventListener("updateend", () => {
      flush();
      // stay near the live edge
      // Drift builds up whenever a chunk arrives late; snap back to the live
      // edge well before it is noticeable.
      const buffered = buffer!.buffered;
      if (buffered.length && buffered.end(0) - player.currentTime > 0.6) {
        player.currentTime = buffered.end(0) - 0.1;
      }
    });
    flush();
  });
}

function connect() {
  const ws = new WebSocket(`${WS_BASE}/ws/view`);
  ws.binaryType = "arraybuffer";

  ws.onmessage = (e) => {
    if (typeof e.data === "string") {
      const msg = JSON.parse(e.data);
      if (msg.type === "live") {
        setStatus("live", true);
        openPlayer(MediaSource.isTypeSupported(msg.mime) ? msg.mime : MIME);
      } else if (msg.type === "question") {
        questionEl.textContent = msg.text;
        counterEl.textContent = `Question ${msg.index + 1} of ${msg.total}`;
      } else if (msg.type === "offline") {
        setStatus("stream offline");
        questionEl.textContent = "—";
        counterEl.textContent = "the interview has ended";
        buffer = null;
      }
      return;
    }
    queue.push(e.data as ArrayBuffer);
    flush();
    player.play().catch(() => {});
  };

  ws.onclose = () => {
    setStatus("reconnecting…");
    setTimeout(connect, 1500);
  };
  ws.onerror = () => ws.close();
}

connect();
