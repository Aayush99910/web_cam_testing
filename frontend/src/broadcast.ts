import { WS_BASE, MIME } from "./config";
import { QUESTIONS } from "./questions";

const preview = document.getElementById("preview") as HTMLVideoElement;
const startBtn = document.getElementById("start") as HTMLButtonElement;
const stopBtn = document.getElementById("stop") as HTMLButtonElement;
const prevBtn = document.getElementById("prev") as HTMLButtonElement;
const nextBtn = document.getElementById("next") as HTMLButtonElement;
const statusEl = document.getElementById("status") as HTMLSpanElement;
const questionEl = document.getElementById("question") as HTMLParagraphElement;
const counterEl = document.getElementById("counter") as HTMLSpanElement;
const qtimerEl = document.getElementById("qtimer") as HTMLSpanElement;
const elapsedEl = document.getElementById("elapsed") as HTMLSpanElement;
const listEl = document.getElementById("list") as HTMLOListElement;

let stream: MediaStream | null = null;
let recorder: MediaRecorder | null = null;
let ws: WebSocket | null = null;

let index = 0;
let startedAt = 0;        // recording start, ms
let questionStartedAt = 0; // current question start, ms
let ticker: number | undefined;

const clock = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
};

function setStatus(text: string, active = false) {
  statusEl.textContent = text;
  statusEl.classList.toggle("live", active);
}

function renderList() {
  listEl.innerHTML = "";
  QUESTIONS.forEach((q, i) => {
    const li = document.createElement("li");
    li.textContent = q;
    li.className = i === index ? "current" : i < index ? "done" : "";
    li.onclick = () => showQuestion(i);
    listEl.appendChild(li);
  });
}

function showQuestion(i: number) {
  index = Math.max(0, Math.min(QUESTIONS.length - 1, i));
  questionEl.textContent = QUESTIONS[index];
  counterEl.textContent = `Question ${index + 1} of ${QUESTIONS.length}`;
  prevBtn.disabled = index === 0;
  nextBtn.disabled = index === QUESTIONS.length - 1;
  questionStartedAt = Date.now();
  qtimerEl.textContent = "00:00";
  renderList();

  // Viewers follow along with whatever is being asked.
  if (ws?.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({
      type: "question",
      index,
      total: QUESTIONS.length,
      text: QUESTIONS[index],
    }));
  }
}

prevBtn.onclick = () => showQuestion(index - 1);
nextBtn.onclick = () => showQuestion(index + 1);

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

    startedAt = Date.now();
    questionStartedAt = Date.now();
    ticker = window.setInterval(() => {
      elapsedEl.textContent = clock(Date.now() - startedAt);
      qtimerEl.textContent = clock(Date.now() - questionStartedAt);
    }, 250);

    stopBtn.disabled = false;
    setStatus("recording", true);
    showQuestion(index); // push the opening question to anyone watching
  };

  ws.onclose = () => stopStreaming();
  ws.onerror = () => setStatus("connection error");
};

function stopStreaming() {
  if (recorder && recorder.state !== "inactive") recorder.stop();
  stream?.getTracks().forEach((t) => t.stop());
  if (ws?.readyState === WebSocket.OPEN) ws.close();
  if (ticker) window.clearInterval(ticker);
  ticker = undefined;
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

showQuestion(0);
