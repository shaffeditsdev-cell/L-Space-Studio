// Makes a video smaller on the phone or computer it is uploaded from, with the device's own video encoder:
// MP4 (H.264), up to 1280 on the long side and 30 frames a second. The sound is kept.
// Whenever that is not possible, or does not help, done gives null and the original is sent.
const LONG = 1280, RATE = 2_000_000, STUCK = 30_000;

/** Returns { done, stop }. done: a smaller Blob, or null to send the original. onProgress gets 0 to 1. */
export function shrinkVideo(file, onProgress) {
  let conv = null, stopped = false, input = null;
  const stop = () => { stopped = true; conv?.cancel().catch(() => {}); };
  const work = async () => {
    if (typeof VideoEncoder == "undefined" || typeof VideoDecoder == "undefined") return null;
    const { Input, Output, Conversion, BlobSource, BufferTarget, Mp4OutputFormat, ALL_FORMATS } = await import("mediabunny");
    input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
    const v = await input.getPrimaryVideoTrack(), secs = await input.computeDuration();
    if (!v || !(secs > 0) || (file.size * 8) / secs < RATE * 1.25) return null; // already small
    const w = await v.getDisplayWidth(), h = await v.getDisplayHeight(), fps = (await v.computePacketStats(120)).averagePacketRate;
    const size = Math.max(w, h) <= LONG ? {} : w >= h ? { width: LONG } : { height: LONG };
    const output = new Output({ format: new Mp4OutputFormat({ fastStart: "in-memory" }), target: new BufferTarget() });
    conv = await Conversion.init({ input, output, tracks: "primary", video: { ...size, ...(fps > 31 ? { frameRate: 30 } : {}), codec: "avc", bitrate: RATE, forceTranscode: true } });
    const lost = conv.discardedTracks.some((d) => d.track.type == "audio" || d.track.type == "video"); // never send a video without its sound
    if (stopped || !conv.isValid || lost) return null;
    let last = Date.now();
    conv.onProgress = (p) => { last = Date.now(); onProgress(p); };
    const watch = setInterval(() => { if (Date.now() - last > STUCK) stop(); }, 2000);
    try { await conv.execute(); } finally { clearInterval(watch); }
    const out = new Blob([output.target.buffer], { type: "video/mp4" });
    return out.size > 1000 && out.size < file.size * 0.9 ? out : null;
  };
  const done = work().catch((e) => { if (!stopped) console.warn("Video sent as it is:", e?.message || e); return null; }).finally(() => { try { input?.dispose?.(); } catch { /* already closed */ } });
  return { done, stop };
}
