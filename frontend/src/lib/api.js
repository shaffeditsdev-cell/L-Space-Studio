// Calls to the Express backend. The AI key lives on the server, never in the browser.
import { blobToDataUrl } from "./fx.js";

let status = null;
/** True when the backend is running and has an AI key configured. */
export async function aiAvailable() {
  if (!status) status = fetch("/api/ai/status").then((r) => (r.ok ? r.json() : { enabled: false })).catch(() => ({ enabled: false }));
  return (await status).enabled;
}

async function post(url, body) {
  const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(data.error || "Request failed"); e.code = data.code || "upstream_error"; throw e; }
  return data;
}

/** Ask the model for JSON. `images` are Blobs (JPEG/PNG). */
export async function aiJson(prompt, { images = [] } = {}) {
  const list = await Promise.all([].concat(images).filter(Boolean).map(blobToDataUrl));
  return (await post("/api/ai/json", { prompt, images: list })).data;
}
/** Ask the model for plain text (spelling fixes). */
export async function aiText(prompt) {
  return (await post("/api/ai/text", { prompt })).text;
}

/** Store a bill photo on the server. Returns its URL. */
export async function uploadImage(blob) {
  const r = await fetch("/api/uploads", { method: "POST", headers: { "Content-Type": blob.type || "image/jpeg" }, body: blob });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || "Upload failed");
  return data.url;
}
