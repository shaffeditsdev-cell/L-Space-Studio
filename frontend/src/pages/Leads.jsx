import { useParams, Navigate } from "react-router-dom";
import { db, ui, useStore, commit } from "../store/db.js";
import { go } from "../lib/nav.js";
import { toast } from "../lib/fx.js";
import { H2, JobTitle, Chip, In, Fld, DateIn } from "../components/ui.jsx";
import { LS, SRC, today, dmy, short, info, status, isOpen, wa, when, calc } from "../lib/core.js";
import { newLead, openQ, openP, openL, deleteJob, wonLead } from "../store/actions.jsx";
import { winRate } from "../lib/biz.js";
import { Stat } from "../components/kit.jsx";
import { DeleteButton } from "../components/Sheet.jsx";
import { Docs } from "../components/Docs.jsx";

function LeadCards() {
  const { jobs } = db;
  const F = { Open: isOpen, "Due today": (j) => isOpen(j) && info(j).next && info(j).next <= today(), Won: (j) => j.stage >= 4, Lost: (j) => !!j.lost && j.stage < 4, All: () => true };
  const list = jobs.map((j, i) => ({ j, i, l: info(j) }))
    .filter((x) => F[ui.lf](x.j) && (ui.lt == "All" || x.l.type == ui.lt) && [x.j.name, x.j.phone, x.l.space, x.j.place, x.l.source].join(" ").toLowerCase().includes(ui.find.toLowerCase()))
    .sort((a, b) => String(a.l.next || "9").localeCompare(String(b.l.next || "9")));
  if (!list.length) return <p className="m">{jobs.length ? "No leads match." : "No leads yet."}</p>;
  return list.map(({ j, i, l }) => (
    <button key={i} className="card job" onClick={() => openL(i)}>
      <span className="row" style={{ flexWrap: "nowrap" }}>
        <span className="av">{short(j.name)[0] || "?"}</span>
        <span style={{ flex: 1 }}><JobTitle>{short(j.name)}</JobTitle><small style={{ display: "block" }}>{l.space} · {l.type}</small></span>
        <span className={`tag ${j.stage >= 4 ? "Approved" : "Sent"}`}>{status(j)}</span>
      </span>
      <small style={{ display: "block", marginTop: 10 }}>{j.phone ? j.phone : "No number yet"} · {l.source}{l.budget ? " · " + l.budget : ""}</small>
      {isOpen(j) && <small style={{ display: "block", ...(l.next && l.next <= today() ? { color: "#ee3482", fontWeight: 600 } : {}) }}>{when(l.next)}</small>}
    </button>
  ));
}

export function LeadList() {
  const { jobs } = useStore();
  const n = jobs.filter(isOpen).length, due = jobs.filter((j) => isOpen(j) && info(j).next && info(j).next <= today()).length, w = winRate();
  const pick = (v) => { ui.lf = v; commit(); };
  return <>
    <div className="row"><H2 style={{ margin: 0 }}>Leads</H2><button className="p" onClick={newLead}>+ New lead</button></div>
    <section className="k-box" style={{ marginTop: 12 }}><div className="k-grid" style={{ margin: 0 }}>
      <Stat n={n} t="Open leads" on={ui.lf == "Open"} onClick={() => pick("Open")} />
      <Stat n={due} t="To call back" bad={due > 0} on={ui.lf == "Due today"} onClick={() => pick("Due today")} />
      <Stat n={w.r == null ? "–" : w.r + "%"} t={w.n ? `Win rate, ${w.w} won of ${w.n}` : "Win rate"} on={ui.lf == "Won"} onClick={() => pick("Won")} />
    </div></section>
    <input type="search" aria-label="Search leads" placeholder="Search name, number, area or source" value={ui.find} style={{ width: "100%" }} onChange={(e) => { ui.find = e.target.value; commit(); }} />
    <div className="seg">{["Open", "Due today", "Won", "Lost", "All"].map((v) => <button key={v} className={ui.lf == v ? "on" : ""} onClick={() => { ui.lf = v; commit(); }}>{v}</button>)}</div>
    <div className="chips" style={{ paddingTop: 0 }}>{["All", "Residential", "Commercial"].map((v) => <Chip key={v} on={ui.lt == v} onClick={() => { ui.lt = v; commit(); }}>{v == "All" ? "All spaces" : v}</Chip>)}</div>
    <div className="cards" id="leadlist"><LeadCards /></div>
  </>;
}

function edit(i, k, v) { const j = db.jobs[i]; if (k == "name" || k == "phone") j[k] = v; else info(j)[k] = v; commit(); }

function setStatus(i, s) {
  const j = db.jobs[i];
  if (j.stage >= 4) { if (s != "Won") toast("Already won. Manage it under Projects"); return; }
  if (s == "Won") { wonLead(i); return; }
  if (["Quoted", "Negotiation"].includes(s) && !(j.q && calc(j.q).t > 0)) { toast("Create the quotation first"); return; }
  j.lost = s == "Lost";
  if (s != "Lost") { j.nego = s == "Negotiation"; j.stage = s == "Negotiation" ? 3 : LS.indexOf(s); }
  toast("Status: " + s); commit();
}

function note(e, i) {
  e.preventDefault();
  const input = e.target.querySelector("#log");
  (db.jobs[i].log ||= []).unshift({ t: input.value, d: today() });
  input.value = "";
  toast("Diary updated"); commit();
}
export { note };

export function LeadDetail() {
  useStore();
  const i = +useParams().id, j = db.jobs[i];
  if (!j) return <Navigate to="/leads" replace />;
  const l = info(j);
  const f = (label, key, type = "text") => <Fld label={label} type={type} value={key == "name" || key == "phone" ? j[key] || "" : l[key] || ""} onCommit={(v) => edit(i, key, v)} />;
  return <>
    <button onClick={() => go("/leads")}>← All leads</button>
    <div className="hero banner"><div><small>{l.type} · {l.source}</small><b className="n">{short(j.name)}</b><small>{l.space}</small></div><span className="av">{short(j.name)[0] || "?"}</span></div>
    <p>{j.phone ? <><a className="btn" href={`tel:${j.phone}`}>Call {j.phone}</a> <a className="btn" href={`https://wa.me/${wa(j.phone)}`} target="_blank" rel="noopener">WhatsApp</a></> : <small>Add a phone number below to call or WhatsApp.</small>}</p>
    <H2>Status</H2>
    <div className="chips" style={{ flexWrap: "wrap", padding: 0 }}>{LS.map((s) => <Chip key={s} on={status(j) == s} onClick={() => setStatus(i, s)}>{s}</Chip>)}</div>
    <p><button className="p" onClick={() => openQ(i)}>{j.q ? "Open quotation" : "Create quotation"}</button>{j.stage >= 4 ? <> <button onClick={() => openP(i)}>Open project</button></> : <> <button onClick={() => wonLead(i)}>Make this a client</button></>}</p>
    {isOpen(j) && <>
      <H2>Next follow-up</H2>
      <div className="card">
        <label>{when(l.next)}<DateIn value={l.next || ""} onCommit={(v) => edit(i, "next", v)} /></label>
        <p>{[["Tomorrow", 1], ["In 3 days", 3], ["Next week", 7]].map(([t, d]) => <span key={t}><button onClick={() => edit(i, "next", today(d))}>{t}</button> </span>)}</p>
      </div>
    </>}
    <H2>Details</H2>
    <div className="card">
      <div className="grid">
        {f("Name", "name")}{f("Contact number", "phone", "tel")}
        <label>Space type<select value={l.type} onChange={(e) => edit(i, "type", e.target.value)}>{["Residential", "Commercial"].map((v) => <option key={v}>{v}</option>)}</select></label>
        {f("Property or business name", "space")}
        <label>Source<select value={l.source} onChange={(e) => edit(i, "source", e.target.value)}>{SRC.map((v) => <option key={v}>{v}</option>)}</select></label>
        {f("Budget", "budget")}
      </div>
      <label>Address<In value={j.place} onCommit={(v) => { j.place = v; commit(); }} /></label>
      {f("Requirement", "need")}
    </div>
    <H2>Conversation notes</H2>
    <form className="card" onSubmit={(e) => note(e, i)}>
      <label>What was discussed?<input id="log" required /></label>
      <button className="p">Add note</button>
      {(j.log || []).map((x, n) => <div key={n} className="line"><span>{x.t}</span><small>{dmy(x.d)}</small></div>)}
    </form>
    {j.id && <Docs section="leads" jobId={j.id} title="Client brief and enquiry documents" cats={["Client brief", "Enquiry", "Drawings or photos", "Other"]} hint="Briefs, enquiry forms, floor plans or reference PDFs from the client." />}
    <p className="delrow"><DeleteButton onClick={() => deleteJob(i, "lead", () => go("/leads"))}>Delete this lead</DeleteButton></p>
  </>;
}
