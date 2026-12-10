// Checks the body of AI requests before any call is made.
const IMAGE = /^data:(image\/(?:jpeg|png|webp|gif));base64,([A-Za-z0-9+/=]+)$/;
const MAX_PROMPT = 20000, MAX_IMAGES = 4;

export function validatePrompt({ images }) {
  return (req, res, next) => {
    const { prompt } = req.body || {};
    if (typeof prompt !== "string" || !prompt.trim()) return res.status(400).json({ error: "prompt is required", code: "bad_request" });
    if (prompt.length > MAX_PROMPT) return res.status(400).json({ error: "prompt is too long", code: "bad_request" });
    const list = req.body.images ?? [];
    if (!Array.isArray(list) || (!images && list.length) || list.length > MAX_IMAGES) return res.status(400).json({ error: "images are not valid", code: "bad_request" });
    const parsed = [];
    for (const u of list) {
      const m = typeof u === "string" && u.match(IMAGE);
      if (!m) return res.status(400).json({ error: "each image must be a base64 JPEG, PNG, WebP or GIF data URL", code: "bad_request" });
      parsed.push({ mediaType: m[1], data: m[2] });
    }
    req.ai = { prompt, images: parsed };
    next();
  };
}
