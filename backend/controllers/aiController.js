// AI features of the original app (bill reading, quotation import, spelling fixes), now on the server.
// Credentials come from `ant auth login` or ANTHROPIC_API_KEY and never reach the browser.
import Anthropic from "@anthropic-ai/sdk";

const MODEL = process.env.ANTHROPIC_MODEL || "claude-opus-5-5";
const client = new Anthropic();

/* ---------- is AI usable? (checked with a free models call, cached) ---------- */
let probe = null, probedAt = 0;
async function enabled() {
  if (probe) {
    const ok = await probe;
    if (Date.now() - probedAt < (ok ? 10 * 60e3 : 60e3)) return ok; // re-check a failure after a minute
  }
  probedAt = Date.now();
  probe = client.models.list({ limit: 1 }).then(() => true, (e) => {
    console.warn("AI is not available:", e?.status || "", e?.message || e);
    return false;
  });
  return probe;
}

export async function status(req, res) {
  res.json({ enabled: await enabled(), model: MODEL });
}

/* ---------- one call to Claude ---------- */
async function ask({ prompt, images }, { effort, maxTokens }) {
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
    const text = await ask(req.ai, { effort: "medium", maxTokens: 16000 });
    res.json({ data: parseJson(text) });
  } catch (e) { fail(e, next); }
}

export async function text(req, res, next) {
  try {
    res.json({ text: await ask(req.ai, { effort: "low", maxTokens: 4000 }) });
  } catch (e) { fail(e, next); }
}
