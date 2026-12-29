// Daily work: photos and videos from site, uploaded by anyone with a staff login.
// Client -> date -> Photos and Videos. The same page serves the studio (admins) and the team workspace,
// so it reads only /api/daily and never the studio's own data.
// Admins share single photos and videos with the client, who sees them on the first page of the client portal.
import { useEffect, useRef, useState } from "react";
import { useSearchParams, useNavigate, useLocation } from "react-router-dom";
import { request } from "../lib/auth.js";
import { today } from "../lib/core.js";
import { toast } from "../lib/fx.js";
import { Ico, DateIn } from "../components/ui.jsx";
import { confirmDelete } from "../components/Sheet.jsx";
import { openViewer } from "../components/Viewer.jsx";
import { addFiles, useUploads, onUploaded, retry, dismiss } from "../lib/dailyUpload.js";
import "../styles/daily.css";

const LAST = "ls-daily-job";
const dayName = (d) => { const t = today(), y = new Date(Date.parse(t) - 864e5).toISOString().slice(0, 10), full = new Date(d + "T00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }), wd = new Date(d + "T00:00").toLocaleDateString("en-IN", { weekday: "short" }); return (d == t ? "Today" : d == y ? "Yesterday" : wd) + ", " + full; };
const many = (n, w) => `${n} ${w}${n == 1 ? "" : "s"}`;
const counts = (l) => { const v = l.filter((x) => x.kind == "video").length, p = l.length - v; return [p && many(p, "photo"), v && many(v, "video")].filter(Boolean).join(", "); };
const group = (l, f) => { const m = new Map(); l.forEach((x) => { const k = f(x); m.has(k) ? m.get(k).push(x) : m.set(k, [x]); }); return [...m]; };
const mins = (s) => Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
const gb = (n) => (n >= 1e9 ? (n / 1e9).toFixed(1) + " GB" : Math.ceil(n / 1e6) + " MB");
const url = (x, what) => `/api/daily/${encodeURIComponent(x.id)}/${what}`;

const KEPT = "Deleted here, but the storage still keeps a hidden copy";

/** Admins: how much space daily work takes, and clearing what is old. Nothing is ever deleted by itself. */
function Space({ data, load }) {
  const [m, setM] = useState("6"), [busy, setBusy] = useState(false), cut = new Date(Date.now() - m * 30 * 864e5).toISOString(), old = data.items.filter((x) => x.at < cut), size = old.reduce((a, x) => a + x.size, 0), age = m == 1 ? "1 month" : m + " months";
  const clear = () => confirmDelete({ title: "Delete old files?", text: `${counts(old)} uploaded more than ${age} ago, for every client. This frees ${gb(size)}. ${old.some((x) => x.shared) ? `${old.filter((x) => x.shared).length} of them are shared, and the client will no longer see them. ` : ""}Download anything you want to keep first.`, yes: `Delete ${old.length}`, onYes: async () => {
    setBusy(true);
    try { const r = await request("POST", "/api/daily/clear", { months: +m }); toast(r.failed ? `${r.n} deleted, ${r.failed} could not be. Try again.` : r.freed ? `${r.n} deleted` : KEPT); } catch (e) { toast(e.message); }
    setBusy(false); load();
  } });
  return <section className="dw-box dw-space"><h2>Storage</h2><p className="dw-hint">Daily work uses {gb(data.used)}.</p>
    <div className="dw-clear"><label>Clear old files<select value={m} onChange={(e) => setM(e.target.value)}>{[1, 3, 6, 12].map((k) => <option key={k} value={k}>Older than {k == 1 ? "1 month" : k + " months"}</option>)}</select></label>
      <button type="button" disabled={!old.length || busy} onClick={clear}>{busy ? "Deleting…" : old.length ? `Delete ${old.length}, ${gb(size)}` : "Nothing this old"}</button></div>
  </section>;
}

function Upload({ jobs, cid }) {
  const here = jobs.filter((j) => j.cid == cid), saved = localStorage.getItem(LAST);
  const [job, setJob] = useState(""), [date, setDate] = useState(today()), [note, setNote] = useState(""), pick = useRef();
  const start = (here.length ? here : jobs).find((j) => j.id == saved) || (here.length == 1 ? here[0] : null), at = jobs.find((j) => j.id == job) || start;
  useEffect(() => { setJob(""); }, [cid]);
  const choose = () => { if (!at) { toast("Choose the client first"); return; } if (date > today()) { toast("The date cannot be in the future"); return; } pick.current.click(); };
  const add = (e) => { const f = [...e.target.files]; e.target.value = ""; if (!f.length) return; localStorage.setItem(LAST, at.id); addFiles(f, { job: at.id, label: at.client, date, note: note.trim() }); setNote(""); };
  return <section className="dw-box">
    <h2>Upload work</h2>
    {jobs.length ? <>
      <div className="dw-form">
        <label>Client and project<select value={at?.id || ""} onChange={(e) => setJob(e.target.value)}><option value="" disabled>Choose the client</option>{group(jobs, (j) => j.cid).map(([k, l]) => l.map((j) => <option key={j.id} value={j.id}>{j.client}{j.project != j.client ? " · " + j.project : ""}</option>))}</select></label>
        <label>Date of the work<DateIn value={date} onCommit={(v) => setDate(v || today())} /></label>
        <label>What was done (optional)<input value={note} maxLength={300} placeholder="False ceiling framing" onChange={(e) => setNote(e.target.value)} /></label>
      </div>
      <input ref={pick} type="file" accept="image/*,video/*" multiple hidden onChange={add} />
      <button type="button" className="p dw-add" onClick={choose}><Ico n="camera" />Add photos or videos</button>
      <p className="dw-hint">Photos and videos are made smaller on this device before they are sent.</p>
    </> : <p className="dw-hint">There is no running project to upload to yet.</p>}
  </section>;
}

function Queue() {
  const l = useUploads(); if (!l.length) return null;
  const left = l.filter((x) => x.st == "wait" || x.st == "send").length, ok = l.filter((x) => x.st == "done").length;
  return <section className="dw-box dw-queue">
    <p role="status"><b>{left ? `Uploading, ${left} left` : ok ? `${ok} uploaded` : "Not uploaded"}</b>{left > 0 && <small> Keep the app open until this is done.</small>}</p>
    {l.filter((x) => x.st != "done").map((x) => <div key={x.id} className="dw-up">
      <span><b>{x.name}</b><small className={x.st == "bad" ? "bad" : ""}>{x.st == "bad" ? x.err : x.st == "wait" ? "Waiting" : x.stop ? "Stopping…" : x.step ? `${x.step}, ${x.pct}%` : x.pct ? `Uploading, ${x.pct}%` : "Starting…"}</small>{x.st == "send" && <i style={{ "--w": x.pct + "%" }} />}</span>
      {x.st == "bad" && !x.big && <button type="button" onClick={() => retry(x)}>Try again</button>}
      <button type="button" onClick={() => dismiss(x)}>{x.st == "bad" ? "Remove" : "Cancel"}</button>
    </div>)}
  </section>;
}

function Tile({ x, onGone, canShare }) {
  const [bare, setBare] = useState(!x.thumb), [busy, setBusy] = useState(false), video = x.kind == "video", title = `${x.client}, ${dayName(x.date)}`;
  const open = () => openViewer({ title, name: `${x.client} ${x.date}${video ? "" : ".jpg"}`, ...(video ? { video: url(x, "file") } : { load: () => url(x, "file") }) });
  const del = () => confirmDelete({ title: `Delete this ${x.kind}?`, text: `Uploaded by ${x.by} for ${x.client}.${x.shared ? " The client will no longer see it." : ""}`, onYes: () => request("DELETE", "/api/daily/" + encodeURIComponent(x.id)).then((r) => { toast(r.freed ? "Deleted" : KEPT); onGone(); }, (e) => toast(e.message)) });
  const share = async (on) => {
    setBusy(true);
    try { const r = await request("POST", `/api/daily/${encodeURIComponent(x.id)}/share`, { on }); toast(!on ? "The client can no longer see this" : r.clients.length ? `Shared. ${x.client} sees it on their home page` : "Ready, but this project has no client login yet"); } catch (e) { toast(e.message); }
    await onGone(); setBusy(false);
  };
  return <figure className="dw-tile">
    <button type="button" className="dw-pic" onClick={open} aria-label={`Open ${x.kind} by ${x.by}${x.note ? ": " + x.note : ""}`}>
      {bare ? <span className="dw-bare"><Ico n="camera" /></span> : <img src={url(x, "thumb")} alt="" loading="lazy" onError={() => setBare(true)} />}
      {video && <span className="dw-play" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M8 5.5v13l11-6.500z" /></svg></span>}
      {video && x.secs > 0 && <em>{mins(x.secs)}</em>}
    </button>
    <figcaption>{x.note && <b>{x.note}</b>}<small>{x.by}, {new Date(x.at).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}</small>{x.project != x.client && <small>{x.project}</small>}
      {canShare ? (x.shared ? <><span className="dw-on">✓ Shared with client</span><button type="button" className="dw-share" disabled={busy} onClick={() => share(false)}>Stop sharing</button></> : <button type="button" className="p dw-share" disabled={busy} onClick={() => share(true)}>{busy ? "Sharing…" : "Share with client"}</button>) : x.shared && <span className="dw-on">✓ Shared with client</span>}
      {x.del && <button type="button" className="dw-del" onClick={del}>Delete</button>}</figcaption>
  </figure>;
}

const Row = ({ t, s, src, onClick }) => <button type="button" className="dw-row" onClick={onClick}>{src ? <img src={src} alt="" loading="lazy" /> : <span className="dw-bare"><Ico n="camera" /></span>}<span><b>{t}</b><small>{s}</small></span><em aria-hidden="true">›</em></button>;
const cover = (l) => { const x = l.find((y) => y.thumb); return x && url(x, "thumb"); };

/** Admins: opens the client's own first page, one button per project. Back returns here. */
function ClientView({ l }) {
  const navigate = useNavigate(), at = useLocation(), jobs = new Map(l.filter((x) => x.job).map((x) => [x.job, x.project]));
  return jobs.size > 0 && <div className="dw-eyes">{[...jobs].map(([id, name]) => <button key={id} type="button" onClick={() => navigate("/view-as-client/" + encodeURIComponent(id), { state: { from: at.pathname + at.search } })}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12z" /><circle cx="12" cy="12" r="3" /></svg>View as client{jobs.size > 1 ? ": " + name : ""}</button>)}</div>;
}

export default function Daily() {
  const [data, setData] = useState(null), [err, setErr] = useState(""), [q, setQ] = useSearchParams();
  const load = () => request("GET", "/api/daily").then((r) => { setData(r); setErr(""); }, (e) => { if (e.status !== 401) setErr(e.message); });
  useEffect(() => { load(); addEventListener("focus", load); const off = onUploaded(load); return () => { removeEventListener("focus", load); off(); }; }, []);
  const cid = q.get("client") || "", day = q.get("date") || "";
  useEffect(() => { scrollTo(0, 0); }, [cid, day]);
  if (!data) return err ? <div className="card"><p>{err}</p><button className="p" onClick={load}>Try again</button></div> : <p className="m pulse">Loading…</p>;
  const newest = [...data.items].sort((a, b) => b.date.localeCompare(a.date) || b.at.localeCompare(a.at));
  const ofClient = newest.filter((x) => x.cid == cid), ofDay = ofClient.filter((x) => x.date == day);
  const name = ofClient[0]?.client || data.jobs.find((j) => j.cid == cid)?.client || "Client";
  const Back = ({ to, children }) => <button type="button" className="dw-back" onClick={() => setQ(to)}><Ico n="back" />{children}</button>;
  let body;
  if (cid && day) body = <><Back to={{ client: cid }}>{name}</Back><h2 className="dw-h">{dayName(day)}</h2><p className="dw-hint">{name}</p>{data.share && <ClientView l={ofDay} />}
    {[["Photos", "photo"], ["Videos", "video"]].map(([t, k]) => { const l = ofDay.filter((x) => x.kind == k); return <section key={k} className="dw-box" aria-label={t}><h2>{t} <small>{l.length}</small></h2>{l.length ? <div className="dw-grid">{l.map((x) => <Tile key={x.id} x={x} onGone={load} canShare={data.share} />)}</div> : <p className="dw-hint">No {t.toLowerCase()} for this day.</p>}</section>; })}</>;
  else if (cid) body = <><Back to={{}}>All clients</Back><h2 className="dw-h">{name}</h2>{data.share && <ClientView l={ofClient} />}
    <section className="dw-box"><h2>Dates</h2>{ofClient.length ? group(ofClient, (x) => x.date).map(([d, l]) => <Row key={d} t={dayName(d)} s={counts(l)} src={cover(l)} onClick={() => setQ({ client: cid, date: d })} />) : <p className="dw-hint">Nothing uploaded for this client yet.</p>}</section></>;
  else body = <section className="dw-box"><h2>Clients</h2>{newest.length ? group(newest, (x) => x.cid).sort((a, b) => a[1][0].client.localeCompare(b[1][0].client, "en", { sensitivity: "base" })).map(([k, l]) => <Row key={k} t={l[0].client} s={`${counts(l)}. Last: ${dayName(l[0].date)}`} src={cover(l)} onClick={() => setQ({ client: k })} />) : <p className="dw-hint">Nothing uploaded yet. Photos and videos appear here under each client, then by date.</p>}</section>;
  return <div className="dw">
    {!cid && <Upload jobs={data.jobs} cid="" />}
    <Queue />
    {body}
    {cid && <Upload jobs={data.jobs} cid={cid} />}
    {!cid && data.used > 0 && <Space data={data} load={load} />}
  </div>;
}
