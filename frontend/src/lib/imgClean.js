// Evens out a bill photo before text reading: shadows, a dark corner or yellowed paper become plain white,
// and the print becomes dark. Works on greyscale pixels (one byte per pixel), in the browser or in Node.

/** Mean of each pixel's (2r+1)² neighbourhood, via a summed-area table: fast at any radius. */
function boxMean(g, w, h, r) {
  const S = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) {
    let row = 0;
    for (let x = 0; x < w; x++) { row += g[y * w + x]; S[(y + 1) * (w + 1) + x + 1] = S[y * (w + 1) + x + 1] + row; }
  }
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1);
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1);
      const s = S[y1 * (w + 1) + x1] - S[y0 * (w + 1) + x1] - S[y1 * (w + 1) + x0] + S[y0 * (w + 1) + x0];
      out[y * w + x] = s / ((y1 - y0) * (x1 - x0));
    }
  }
  return out;
}

/** Greyscale pixels -> new pixels with the background divided out and the contrast stretched. */
export function flatten(g, w, h) {
  const bg = boxMean(g, w, h, Math.max(15, Math.round(Math.max(w, h) / 45)));
  const n = new Float32Array(w * h), hist = new Uint32Array(256);
  for (let i = 0; i < n.length; i++) { const v = Math.min(255, (g[i] / (bg[i] + 1)) * 255); n[i] = v; hist[v | 0]++; }
  const at = (p) => { let c = 0; for (let v = 0; v < 256; v++) { c += hist[v]; if (c >= p * n.length) return v; } return 255; };
  const lo = at(0.02), hi = Math.max(lo + 20, at(0.6));
  const out = new Uint8ClampedArray(w * h);
  for (let i = 0; i < n.length; i++) out[i] = ((n[i] - lo) / (hi - lo)) * 255;
  return out;
}
