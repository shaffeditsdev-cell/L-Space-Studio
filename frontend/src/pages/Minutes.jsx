// Minutes of meeting inside a project (admins). Each one can be shown to the client, who can comment and reply.
// The text lives on the server apart from the studio data (backend/lib/meetings.js).
import { useEffect, useState } from "react";
import { request } from "../lib/auth.js";
import { saveNow } from "../store/sync.js";
import { today } from "../lib/core.js";
import { longDay } from "../lib/biz.js";
import { toast } from "../lib/fx.js";
import { DateIn, Ico } from "../components/ui.jsx";
import { confirmDelete } from "../components/Sheet.jsx";
import { reload } from "../components/Share.jsx";
import { Comments } from "../components/Comments.jsx";
import { useReminders, loadReminders, clock } from "../lib/reminders.js";
import "../styles/meetings.css";

const url = (id, more = "") => "/api/meetings/" + encodeURIComponent(id) + more;
export const whenOf = (m) => [longDay(m.date), clock(m.time)].filter(Boolean).join(", ");

/* What is being typed is kept on this device until it is saved, so a call or a closed tab does not lose the minutes. */
const draftKey = (job, id) => `ls-minutes:${job}:${id || "new"}`;
const draft = { get: (k) => { try { return JSON.parse(sessionStorage.getItem(k)); } catch { return null; } }, set: (k, v) => { try { v ? sessionStorage.setItem(k, JSON.stringify(v)) : sessionStorage.removeItem(k); } catch { /* private window */ } } };

function Form({ j, m, onSaved, onClose }) {
  const k = draftKey(j.id, m?.id), [f, setF] = useState(() => draft.get(k) || (m ? { title: m.title, date: m.date, time: m.time, who: m.who, text: m.text, show: !!m.shared } : { title: "", date: today(), time: "", who: "", text: "", show: false }));
  const [err, setErr] = useState(""), [busy, setBusy] = useState(false);
  const put = (n, v) => setF((x) => { const y = { ...x, [n]: v }; draft.set(k, y); return y; });
  const save = async (e) => {
    e.preventDefault(); setBusy(true); setErr("");
    try {
      if (!m) await saveNow(); // a project made a moment ago must be on the server first
      const r = await request(m ? "PUT" : "POST", m ? url(m.id) : "/api/meetings", { ...f, job: j.id });
      draft.set(k, null);
      toast(!f.show ? "Minutes saved. Only LSPACE sees them" : r.clients.length ? "Minutes saved. The client can see them" : "Minutes saved, but this project has no client login yet");
      onSaved(r);
    } catch (x) { setErr(x.message); setBusy(false); }
  };
  return <form className="card" onSubmit={save}>
    <h2 style={{ marginTop: 0 }}>{m ? "Edit minutes" : "New minutes of meeting"}</h2>
    <label>Meeting name<input required maxLength={120} value={f.title} placeholder="Kitchen design review" onChange={(e) => put("title", e.target.value)} /></label>
    <div className="mt-two"><label>Date<DateIn value={f.date} onCommit={(v) => put("date", v)} /></label><label>Time (optional)<input type="time" value={f.time} onChange={(e) => put("time", e.target.value)} /></label></div>
    <label>Who was there (optional)<input maxLength={300} value={f.who} onChange={(e) => put("who", e.target.value)} /></label>
    <label>Minutes<textarea required rows={10} maxLength={20000} value={f.text} placeholder="What was discussed, what was decided and who does what next" onChange={(e) => put("text", e.target.value)} /></label>
    <label className="line check"><input type="checkbox" checked={f.show} onChange={(e) => put("show", e.target.checked)} /><span>Show these minutes to the client<small style={{ display: "block" }}>They can read them, comment and reply. Later changes show to them too.</small></span></label>
    {err && <p className="warn" role="alert">{err}</p>}
    <p className="row"><button type="button" onClick={() => { draft.set(k, null); onClose(); }}>Cancel</button><button className="p" disabled={busy}>{busy ? "Saving…" : "Save minutes"}</button></p>
  </form>;
}

function One({ m, set, onEdit, onBack }) {
  const [busy, setBusy] = useState(false);
  const share = async (show) => { setBusy(true); try { const r = await request("PUT", url(m.id), { ...m, show }); set(r); toast(!show ? "The client can no longer see these minutes" : r.clients.length ? "The client can see these minutes now" : "Ready, but this project has no client login yet"); } catch (e) { toast(e.message); } setBusy(false); };
  const del = () => confirmDelete({ title: "Delete these minutes?", text: `${m.title}, ${longDay(m.date)}.${m.comments.length ? ` Its ${m.comments.length} comment${m.comments.length == 1 ? "" : "s"} go too.` : ""}${m.shared ? " The client will no longer see it." : ""}`, onYes: () => request("DELETE", url(m.id)).then((r) => { toast("Minutes deleted"); onBack(); set(r); reload(); }, (e) => toast(e.message)) });
  return <>
    <button type="button" className="k-back" onClick={onBack}>← All minutes</button>
    <article className="card mt-one"><h2>{m.title}</h2><p className="m">{whenOf(m)} · Written by {m.by}</p>
      {m.who && <p><small>Who was there</small><br />{m.who}</p>}
      <p className="mt-text">{m.text}</p>
      <p className="mt-share"><span>{m.shared ? "✓ The client can see this" : "Only LSPACE sees this"}</span><button type="button" className={m.shared ? "" : "p"} disabled={busy} onClick={() => share(!m.shared)}>{m.shared ? "Stop sharing" : "Share with client"}</button></p>
      <div className="mt-two"><button type="button" onClick={onEdit}>Edit</button><button type="button" className="mt-del" onClick={del}>Delete</button></div></article>
    <div className="card"><Comments list={m.comments} onSend={async (text, to) => set(await request("POST", url(m.id, "/comments"), { text, to }))}
      onDelete={(c) => confirmDelete({ title: "Delete this comment?", text: `By ${c.by}.${m.comments.some((x) => x.to == c.id) ? " The replies under it go too." : ""}`, onYes: () => request("DELETE", url(m.id, "/comments/" + encodeURIComponent(c.id))).then(set, (e) => toast(e.message)) })} />
      {!m.shared && <p className="m">The client sees these comments too, once you share the minutes.</p>}</div>
  </>;
}

export default function Minutes({ j }) {
  const [l, setL] = useState(null), [err, setErr] = useState(""), [at, setAt] = useState(""), [form, setForm] = useState(() => (draft.get(draftKey(j.id)) ? "new" : ""));
  const set = (r) => { setL(r.meetings); setErr(""); if (r.clients) reload(); };
  const load = () => request("GET", "/api/meetings?job=" + encodeURIComponent(j.id)).then(set, (e) => { if (e.status !== 401) setErr(e.message); });
  useEffect(() => { load(); const t = setInterval(load, 20e3); addEventListener("focus", load); return () => { clearInterval(t); removeEventListener("focus", load); }; }, [j.id]);
  const m = l?.find((x) => x.id == at);
  // Reading the comments clears the "new" mark for everyone at the studio.
  useEffect(() => { if (m?.fresh) request("POST", url(m.id, "/read")).then((r) => { set(r); loadReminders(); }, () => {}); }, [m?.id, m?.fresh]);
  if (!l) return err ? <div className="card"><p>{err}</p><button className="p" onClick={load}>Try again</button></div> : <p className="m pulse">Loading…</p>;
  if (form == "new" || (form && m)) return <Form key={form} j={j} m={form == "new" ? null : m} onClose={() => setForm("")} onSaved={(r) => { set(r); setAt(r.id); setForm(""); }} />;
  if (m) return <One m={m} set={set} onEdit={() => setForm("edit")} onBack={() => setAt("")} />;
  return <><p><button className="p" onClick={() => { setAt(""); setForm("new"); }}>+ New minutes of meeting</button></p>
    {l.length ? <div className="card">{l.map((x) => <button key={x.id} type="button" className="k-line" onClick={() => setAt(x.id)}><span><b>{x.title}{x.fresh > 0 && <span className="cl-new">{x.fresh} new</span>}</b><small>{whenOf(x)}</small><small>{x.shared ? "✓ Client can see" : "Only LSPACE"}{x.comments.length ? ` · ${x.comments.length} comment${x.comments.length == 1 ? "" : "s"}` : ""}</small></span><em>›</em></button>)}</div>
      : <div className="card td-none"><Ico n="task" /><b>No minutes yet</b><span className="m">Write down what was discussed and decided, then share it with the client.</span></div>}</>;
}
/** How many client comments are waiting on this project. */
export const useWaiting = (jobId) => useReminders().waiting.filter((x) => x.jobId == jobId).reduce((a, x) => a + x.n, 0);
