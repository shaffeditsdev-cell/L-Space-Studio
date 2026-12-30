// Comments and replies under minutes of meeting. The studio and the client portal use the same one.
// onSend(text, to) and onDelete(comment) return promises. Without onSend it is only for reading.
import { useState } from "react";
import { toast } from "../lib/fx.js";
import "../styles/meetings.css";

const when = (iso) => new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

function Write({ label, to, onSend, onDone }) {
  const [t, setT] = useState(""), [busy, setBusy] = useState(false);
  const send = async (e) => {
    e.preventDefault();
    if (!t.trim()) return;
    setBusy(true);
    try { await onSend(t.trim(), to); setT(""); onDone?.(); } catch (x) { toast(x.message); }
    setBusy(false);
  };
  return <form className="mc-form" onSubmit={send}>
    <label>{label}<textarea rows={2} maxLength={2000} value={t} autoFocus={!!to} onChange={(e) => setT(e.target.value)} /></label>
    <p>{to && <button type="button" onClick={onDone}>Cancel</button>}<button className="p" disabled={busy || !t.trim()}>{busy ? "Sending…" : "Send"}</button></p>
  </form>;
}

export function Comments({ list, onSend, onDelete }) {
  const [to, setTo] = useState("");
  const One = (c) => <div key={c.id} className={"mc" + (c.client ? " cl" : "")}>
    <p><b>{c.by}</b><small>{c.client && onDelete ? "Client · " : ""}{when(c.at)}</small></p><p className="mt-text">{c.text}</p>
    {(onSend || onDelete) && <p className="mc-act">{onSend && <button type="button" onClick={() => setTo(c.id)}>Reply</button>}{onDelete && <button type="button" onClick={() => onDelete(c)}>Delete</button>}</p>}
  </div>;
  return <section className="mc-all" aria-label="Comments"><h3>Comments {list.length > 0 && <small>{list.length}</small>}</h3>
    {!list.length && <p className="m">No comments yet.</p>}
    {list.filter((c) => !c.to).map((c) => { const under = list.filter((x) => x.to == c.id), at = [c, ...under].find((x) => x.id == to); return <div key={c.id} className="mc-t">{One(c)}{under.length > 0 && <div className="mc-in">{under.map(One)}</div>}
      {at && onSend && <Write key={to} label={"Reply to " + at.by} to={to} onSend={onSend} onDone={() => setTo("")} />}</div>; })}
    {onSend && !to && <Write label="Add a comment" onSend={onSend} />}
  </section>;
}
