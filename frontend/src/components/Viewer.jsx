// Full-screen preview for anything with pages: PDFs made here, uploaded PDFs, shared designs, charts and photos.
// openViewer({ title, name, video }): plays a video from its address instead.
// openViewer({ title, name, load }): load() gives a pdf-lib document, a Blob, bytes or an address.
// It sits outside the app's own tree, so the studio and the client portal both use it as it is.
import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { saveFile, pdfToJpegs, toast } from "../lib/fx.js";
import "../styles/viewer.css";

const MAX_PAGES = 60, X = <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>;
let root = null;
/** The preview adds one step to the history, so the phone's Back button closes it and stays on the same page. */
const leave = () => { if (history.state?.vw) history.back(); else close(); };
const close = () => { root?.r.unmount(); root?.el.remove(); root = null; document.documentElement.classList.remove("vw-on"); };

export async function toBlob(v) {
  if (typeof v == "string") { const r = await fetch(v, { credentials: "same-origin" }); if (!r.ok) throw new Error(); return r.blob(); }
  if (v instanceof Blob) return v;
  return new Blob([v.save ? await v.save() : v], { type: "application/pdf" });
}

function Viewer({ title, name, load, video }) {
  const [pages, setPages] = useState([]), [msg, setMsg] = useState("Preparing the preview…"), [file, setFile] = useState(null), [zoom, setZoom] = useState(1), box = useRef(), top = useRef();
  useEffect(() => {
    let gone = false; const urls = [], add = (b) => { const u = URL.createObjectURL(b); urls.push(u); setPages((l) => [...l, u]); }, back = document.activeElement;
    top.current.focus();
    if (video) setMsg("");
    else (async () => {
      let b;
      try { b = await toBlob(await load()); if (gone) return; setFile(b); } catch { if (!gone) setMsg("This could not be opened. Check your connection and try again."); return; }
      try {
        if (b.type.startsWith("image/")) { add(b); setMsg(""); return; }
        const width = Math.min(1800, Math.max(1000, Math.round(box.current.clientWidth * (devicePixelRatio || 1))));
        const r = await pdfToJpegs(new Uint8Array(await b.arrayBuffer()), MAX_PAGES, width, (p) => { if (gone) throw new Error("closed"); add(p); setMsg(""); });
        if (r.pages > r.read) setMsg(`Showing the first ${r.read} of ${r.pages} pages. Download it to see the rest.`);
      } catch { if (!gone) setMsg("The preview is not available for this file. You can still download it."); }
    })();
    const key = (e) => { if (e.key == "Escape") { e.stopPropagation(); leave(); } };
    addEventListener("keydown", key, true); addEventListener("popstate", close);
    return () => { gone = true; removeEventListener("keydown", key, true); removeEventListener("popstate", close); urls.forEach((u) => URL.revokeObjectURL(u)); back?.focus?.({ preventScroll: true }); };
  }, []);
  const save = async () => { try { const how = await saveFile(file, name); toast(how == "saved" ? "Saved" : "Downloaded"); } catch { toast("Not saved. Try again"); } };
  return <div className="vw" role="dialog" aria-modal="true" aria-label={"Preview of " + title}>
    <div className="vw-bar"><button ref={top} className="vw-b" onClick={leave} aria-label="Close preview">{X}</button><b>{title}</b>
      {!video && <span className="vw-z"><button className="vw-b" aria-label="Zoom out" disabled={zoom <= 1} onClick={() => setZoom((z) => Math.max(1, z - 0.5))}>−</button><button className="vw-b" aria-label="Zoom in" disabled={zoom >= 3} onClick={() => setZoom((z) => Math.min(3, z + 0.5))}>+</button></span>}
      {video ? <a className="vw-dl" href={video + "?download=1"} download={name}>Download</a> : <button className="vw-dl" disabled={!file} onClick={save}>Download</button>}</div>
    <div className="vw-body" ref={box} onClick={(e) => { if (e.target === e.currentTarget) leave(); }}>
      {video && <video src={video} controls autoPlay playsInline onError={() => setMsg("This video cannot be played here. Press Download to watch it.")} />}
      {pages.map((u, i) => <img key={u} src={u} alt={`Page ${i + 1}`} style={{ width: zoom * 100 + "%", maxWidth: zoom > 1 ? "none" : undefined }} />)}
      {msg && <p role="status">{msg}</p>}
    </div>
  </div>;
}
export function openViewer(o) {
  close();
  if (!history.state?.vw) history.pushState({ ...history.state, vw: 1 }, "");
  const el = document.body.appendChild(document.createElement("div")), r = createRoot(el);
  root = { el, r }; document.documentElement.classList.add("vw-on");
  r.render(<Viewer {...o} name={(o.name || o.title).replace(/[^\p{L}\p{N} ._()-]/gu, "-")} />);
}

/* ---------- small picture of a PDF's first page ---------- */
const thumbs = new Map(); let line = Promise.resolve();
/** Read one at a time and only once it scrolls into view. Files over 4 MB keep the plain PDF badge, to spare mobile data. */
export function PdfThumb({ id, url, size = 0, onClick, label }) {
  const el = useRef(), [src, setSrc] = useState(thumbs.get(id) || "");
  useEffect(() => {
    if (src || size > 4 * 1048576) return;
    let gone = false;
    const o = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return; o.disconnect();
      line = line.then(async () => {
        if (gone) return;
        if (!thumbs.has(id)) await pdfToJpegs(new Uint8Array(await (await toBlob(url)).arrayBuffer()), 1, 240, (b) => { thumbs.set(id, URL.createObjectURL(b)); });
        if (!gone) setSrc(thumbs.get(id) || "");
      }).catch(() => {});
    }, { rootMargin: "120px" });
    o.observe(el.current);
    return () => { gone = true; o.disconnect(); };
  }, [id]);
  return <button type="button" ref={el} className={"pdf-th" + (src ? " on" : "")} onClick={onClick} aria-label={label}>{src ? <img src={src} alt="" /> : "PDF"}</button>;
}
