// AI features of the original app (bill reading, quotation import, spelling fixes), now on the server.
// Two providers; keys stay on the server and never reach the browser:
//   Claude (Anthropic): ANTHROPIC_API_KEY, or `ant auth login`. Paid per use; best results.
//   Gemini (Google):    GEMINI_API_KEY from aistudio.google.com. Has a free tier (Google may use free-tier
//                       requests to improve its products). Used when GEMINI_API_KEY is set and ANTHROPIC_API_KEY
//                       is not, or when AI_PROVIDER=gemini.
import Anthropic from "@anthropic-ai/sdk";

const GEMINI_KEY = process.env.GEMINI_API_KEY || "";
const PROVIDER = (process.env.AI_PROVIDER || (GEMINI_KEY && !process.env.ANTHROPIC_API_KEY ? "gemini" : "claude")).toLowerCase();
const gemini = PROVIDER === "gemini";
const MODEL = gemini ? process.env.GEMINI_MODEL || "gemini-2.5-flash" : process.env.ANTHROPIC_MODEL || "claude-opus-5-5";
const client = gemini ? null : new Anthropic();
// GEMINI_BASE is only for tests against a local stand-in.
const GEMINI_BASE = (process.env.GEMINI_BASE || "https://generativelanguage.googleapis.com/v1beta").replace(/\/$/, "");
const aiError = (message, status, code) => Object.assign(new Error(message), { status, code });

/** One call to the Gemini REST API (no extra package needed). */
async function gem(path, body) {
  if (!GEMINI_KEY) throw aiError("AI is not set up on the server", 503, "not_granted");
  let r;
  try {
    r = await fetch(GEMINI_BASE + path, {
      method: body ? "POST" : "GET",
      headers: { "x-goog-api-key": GEMINI_KEY, ...(body ? { "content-type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(120e3),
    });
  } catch (e) { console.error("Gemini unreachable:", e?.message || e); throw aiError("The AI service had a problem. Try again.", 502, "upstream_error"); }
  const d = await r.json().catch(() => ({}));
  if (r.ok) return d;
  const msg = d?.error?.message || r.statusText;
  // Google refuses the free tier to some accounts/projects: only billing (or a key from another account) helps.
  if (/free tier is not available|set up billing|billing to upgrade/i.test(msg)) { probe = null; console.error("Gemini:", msg); throw aiError("Google's free AI tier is not available for this key. Turn on billing in Google AI Studio, or use a key from another Google account.", 503, "no_free_tier"); }
  if (r.status === 429) throw aiError("Too many requests. Wait a moment and try again.", 429, "rate_limited");
  if (r.status === 401 || r.status === 403 || /api key/i.test(msg)) { probe = null; console.error("Gemini key problem:", msg); throw aiError("AI is not set up on the server", 503, "not_granted"); }
  if (r.status === 400) { console.error("Gemini 400:", msg); throw aiError("The file or text could not be read", 400, "bad_request"); }
  console.error("Gemini API error", r.status, msg);
  throw aiError("The AI service had a problem. Try again.", 502, "upstream_error");
}

async function askGemini({ prompt, images }, { maxTokens, json }) {
  const d = await gem(`/models/${encodeURIComponent(MODEL)}:generateContent`, {
    contents: [{ role: "user", parts: [...images.map((i) => ({ inline_data: { mime_type: i.mediaType, data: i.data } })), { text: prompt }] }],
    generationConfig: { maxOutputTokens: maxTokens, ...(json ? { responseMimeType: "application/json" } : {}) },
  });
  if (d?.promptFeedback?.blockReason) throw aiError("The request was declined", 422, "refused");
  const c = d?.candidates?.[0];
  if (c?.finishReason === "SAFETY" || c?.finishReason === "PROHIBITED_CONTENT") throw aiError("The request was declined", 422, "refused");
  if (c?.finishReason === "MAX_TOKENS") throw aiError("The answer was too long. Try fewer pages or lines.", 422, "too_long");
  const out = (c?.content?.parts || []).filter((p) => typeof p.text === "string" && !p.thought).map((p) => p.text).join("").trim();
  if (!out) throw aiError("The AI service had a problem. Try again.", 502, "upstream_error");
  return out;
}

/* ---------- is AI usable? (checked with a free models call, cached) ---------- */
let probe = null, probedAt = 0;
async function enabled() {
  if (probe) {
    const ok = await probe;
    if (Date.now() - probedAt < (ok ? 10 * 60e3 : 60e3)) return ok; // re-check a failure after a minute
  }
  probedAt = Date.now();
  const check = gemini
    ? (GEMINI_KEY ? gem(`/models/${encodeURIComponent(MODEL)}:generateContent`, { contents: [{ role: "user", parts: [{ text: "Reply with: ok" }] }], generationConfig: { maxOutputTokens: 200 } }) : Promise.reject(new Error("GEMINI_API_KEY is not set")))
    : client.models.list({ limit: 1 });
  probe = check.then(() => true, (e) => {
    console.warn("AI is not available:", e?.status || "", e?.message || e);
    return false;
  });
  return probe;
}

export async function status(req, res) {
  res.json({ enabled: await enabled(), model: MODEL, provider: gemini ? "gemini" : "claude" });
}

/* ---------- one call to Claude ---------- */
async function ask({ prompt, images }, { effort, maxTokens, json = false }) {
  if (gemini) return askGemini({ prompt, images }, { maxTokens, json });
  const content = [
    ...images.map((i) => ({ type: "image", source: { type: "base64", media_type: i.mediaType, data: i.data } })),
    { type: "text", text: prompt },
  ];
  const r = await client.beta.messages.create({
    model: MODEL,
    max_tokens: maxTokens,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort },
    messages: [{ role: "user", content }],
  });
  if (r.stop_reason === "refusal") throw Object.assign(new Error("The request was declined"), { status: 422, code: "refused" });
  if (r.stop_reason === "max_tokens") throw Object.assign(new Error("The answer was too long. Try fewer pages or lines."), { status: 422, code: "too_long" });
  return r.content.filter((b) => b.type === "text").map((b) => b.text).join("").trim();
}

/** Turns SDK errors into short messages with a code the app understands. */
function fail(e, next) {
  if (gemini && e?.code) return next(e);
  if (e instanceof Anthropic.RateLimitError) return next(Object.assign(new Error("Too many requests. Wait a moment and try again."), { status: 429, code: "rate_limited" }));
  if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) { probe = null; return next(Object.assign(new Error("AI is not set up on the server"), { status: 503, code: "not_granted" })); }
  if (e instanceof Anthropic.BadRequestError) return next(Object.assign(new Error("The file or text could not be read"), { status: 400, code: "bad_request" }));
  if (e instanceof Anthropic.APIError) { console.error("Claude API error", e.status, e.message); return next(Object.assign(new Error("The AI service had a problem. Try again."), { status: 502, code: "upstream_error" })); }
  if (e?.code) return next(e);
  // Missing credentials surface as a plain error from the SDK.
  console.warn("AI call failed:", e?.message || e);
  return next(Object.assign(new Error("AI is not available right now"), { status: 503, code: "not_granted" }));
}

/** Pulls the first JSON object or array out of a reply (tolerates ```json fences). */
function parseJson(t) {
  const s = t.replace(/^```(?:json)?\s*|\s*```$/g, "");
  try { return JSON.parse(s); } catch {}
  const a = s.search(/[{[]/), b = Math.max(s.lastIndexOf("}"), s.lastIndexOf("]"));
  if (a >= 0 && b > a) return JSON.parse(s.slice(a, b + 1));
  throw Object.assign(new Error("The answer was not in the expected format"), { status: 502, code: "bad_answer" });
}

export async function json(req, res, next) {
  try {
    const text = await ask(req.ai, { effort: "medium", maxTokens: 16000, json: true });
    res.json({ data: parseJson(text) });
  } catch (e) { fail(e, next); }
}

export async function text(req, res, next) {
  try {
    res.json({ text: await ask(req.ai, { effort: "low", maxTokens: 4000 }) });
  } catch (e) { fail(e, next); }
}
