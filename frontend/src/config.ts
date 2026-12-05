// Same-origin: Vite proxies /ws and /api to the FastAPI backend in dev, so this
// works on localhost, on the LAN, and through an HTTPS tunnel with no changes.
const base = import.meta.env.VITE_API_ORIGIN ?? location.host;
export const WS_BASE = `${location.protocol === "https:" ? "wss" : "ws"}://${base}`;
export const MIME = "video/webm;codecs=vp8,opus";
