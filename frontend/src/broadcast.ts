import { WS_BASE, MIME } from "./config";

const preview = document.getElementById("preview") as HTMLVideoElement;
const startBtn = document.getElementById("start") as HTMLButtonElement;
const stopBtn = document.getElementById("stop") as HTMLButtonElement;
const status = document.getElementById("status") as HTMLSpanElement;

let stream: MediaStream | null = null;
let recorder: MediaRecorder | null = null;
let ws: WebSocket | null = null;

function setStatus(text: string, active = false) {
  status.textContent = text;
  status.classList.toggle("live", active);
}

startBtn.onclick = async () => {
  startBtn.disabled = true;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video: { width: 960, height: 540, frameRate: 24 },
      audio: true,
    });
  } catch (err) {
    setStatus("camera blocked");
    startBtn.disabled = false;
    console.error(err);
    return;
  }
  preview.srcObject = stream;

  ws = new WebSocket(`${WS_BASE}/ws/broadcast?mime=${encodeURIComponent(MIME)}`);
  ws.binaryType = "arraybuffer";

  ws.onopen = () => {
    recorder = new MediaRecorder(stream!, { mimeType: MIME, videoBitsPerSecond: 1_200_000 });
    recorder.ondataavailable = (e) => {
      if (e.data.size > 0 && ws?.readyState === WebSocket.OPEN) ws.send(e.data);
    };
    // Chunk size sets the latency floor: a viewer cannot see frame N until the
    // chunk holding it is closed and sent. 200ms trades a little overhead for
    // ~300ms less lag than the 500ms we started with.
    recorder.start(200);
    stopBtn.disabled = false;
    setStatus("recording", true);
  };

  ws.onclose = () => stopStreaming();
  ws.onerror = () => setStatus("connection error");
};

function stopStreaming() {
  recorder?.state !== "inactive" && recorder?.stop();
  stream?.getTracks().forEach((t) => t.stop());
  ws?.readyState === WebSocket.OPEN && ws.close();
  preview.srcObject = null;
  recorder = null;
  stream = null;
  ws = null;
  startBtn.disabled = false;
  stopBtn.disabled = true;
  setStatus("not recording");
}

stopBtn.onclick = stopStreaming;
window.addEventListener("beforeunload", stopStreaming);
