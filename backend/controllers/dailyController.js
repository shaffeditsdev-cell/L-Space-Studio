// Daily work: photos and videos from site. Staff only (routes/daily.js); lib/daily.js decides who sees which file.
import { pipeline } from "node:stream";
import { listDaily, findDaily, mayDelete, beginUpload, addPiece, finishUpload, cancelUpload, readThumb, streamDaily, removeDaily, clearOld, downloadName } from "../lib/daily.js";

const notFound = (res) => res.status(404).json({ error: "Not found", code: "not_found" });

export function list(req, res) { res.set("Cache-Control", "no-store").json(listDaily(req.user)); }

export function begin(req, res, next) { try { res.status(201).json(beginUpload(req.user, req.body || {})); } catch (e) { next(e); } }
export async function piece(req, res, next) { try { res.json(await addPiece(req.user, req.params.id, Number(req.query.at), req.body)); } catch (e) { next(e); } }
export async function finish(req, res, next) { try { res.status(201).json(await finishUpload(req.user, req.params.id, req.body)); } catch (e) { next(e); } }
export async function cancel(req, res, next) { try { await cancelUpload(req.user, req.params.id); res.json({ ok: true }); } catch (e) { next(e); } }

export async function remove(req, res, next) {
  try {
    const d = findDaily(req.user, req.params.id);
    if (!d) return notFound(res);
    if (!mayDelete(req.user, d)) return res.status(403).json({ error: "Only the person who uploaded it, or an admin, can delete it", code: "forbidden" });
    res.json({ ok: true, freed: await removeDaily(d) });
  } catch (e) { next(e); }
}

/** POST /api/daily/clear { months } (admin) */
export async function clear(req, res, next) { try { res.json(await clearOld(req.body?.months)); } catch (e) { next(e); } }

export async function thumb(req, res, next) {
  try {
    const d = findDaily(req.user, req.params.id), buf = d && (await readThumb(d));
    if (!buf) return notFound(res);
    res.set({ "Content-Type": "image/jpeg", "Cache-Control": "private, max-age=86400" }).send(buf);
  } catch (e) { next(e); }
}

/** GET /api/daily/:id/file[?download=1]. Answers a Range (one part of the file): iPhones play a video only this way. */
export async function file(req, res, next) {
  try {
    const d = findDaily(req.user, req.params.id);
    if (!d) return notFound(res);
    const m = /^bytes=(\d*)-(\d*)$/.exec(req.get("range") || "");
    let range = null;
    if (m && (m[1] || m[2])) {
      const start = m[1] ? Number(m[1]) : Math.max(0, d.size - Number(m[2])), end = m[1] && m[2] ? Math.min(Number(m[2]), d.size - 1) : d.size - 1;
      if (start > end || start >= d.size) return res.status(416).set("Content-Range", `bytes */${d.size}`).end();
      range = { start, end };
    }
    const body = await streamDaily(d, range);
    if (!body) return notFound(res);
    res.status(range ? 206 : 200).set({
      "Content-Type": d.mime, "Content-Length": String(range ? range.end - range.start + 1 : d.size), "Accept-Ranges": "bytes", "Cache-Control": "private, max-age=3600",
      "Content-Disposition": `${req.query.download ? "attachment" : "inline"}; filename="${downloadName(d)}"`,
      ...(range ? { "Content-Range": `bytes ${range.start}-${range.end}/${d.size}` } : {}),
    });
    pipeline(body, res, () => {}); // the viewer closing a video half way is normal
  } catch (e) { next(e); }
}
