// Client portal: the client's own projects, shared designs, site updates, invoices and payment details.
// Everything comes from GET /api/client/overview, which the server builds from this client's own projects only.
import { useEffect, useState } from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import { request } from "../../lib/auth.js";
import { logoUrl, toast, saveFile } from "../../lib/fx.js";
import { dmy, rs, K, sumRows } from "../../lib/core.js";
import { Sheet } from "../../components/Sheet.jsx";
import { Toast } from "../../components/Toast.jsx";
import { Account } from "../../components/Account.jsx";
import { H2, Ring, Seg } from "../../components/ui.jsx";

const STEPS = ["Approved", "Advance paid", "Mid payment paid", "Handed over"];
const TAG = { received: ["Received", "Approved"], due: ["Due now", "Sent"], later: ["Later", ""] };

function Overview({ j }) {
  return <>
    <div className="tiles three">
      <div className="card tile"><small>Stage</small><b>{j.stageName}</b></div>
      <div className="card tile"><small>Progress</small><b>{j.progress}%</b></div>
      <div className="card tile"><small>Balance</small><b>{j.balance == null ? "—" : K(j.balance)}</b></div>
    </div>
    {j.stage >= 4 && <div className="card"><span className="steps">{STEPS.map((s, n) => <i key={s} className={n <= j.stage - 4 ? "d" : ""} title={s} />)}</span><small style={{ display: "block", marginTop: 6 }}>{STEPS.map((s, n) => (n <= j.stage - 4 ? "✓ " : "") + s).join("  ·  ")}</small></div>}
    {j.schedule ? <>
      <H2>Work schedule</H2>
      <div className="card works">
        <p className="m" style={{ marginTop: 0 }}>{dmy(j.schedule.start)} to {dmy(j.schedule.end)}</p>
        {j.schedule.works.map((w, n) => <div key={n} className="line"><span style={{ flex: 1 }}>{w.name}<div className="work-bar"><i style={{ width: w.done + "%" }} /></div></span><small>{dmy(w.from)} – {dmy(w.to)}</small></div>)}
      </div>
    </> : <p className="m">Your work schedule will appear here once it is planned.</p>}
    {j.updates.length > 0 && <><H2>Latest update</H2><div className="card"><div className="line"><span>{j.updates[0].t}</span><small>{dmy(j.updates[0].d)}</small></div></div></>}
  </>;
}

function Designs({ j }) {
  if (!j.designs.length) return <div className="card"><p className="m" style={{ margin: 0 }}>No designs have been shared with you yet.</p></div>;
  return <div className="card">{j.designs.map((d) => {
    const url = `/api/client/designs/${encodeURIComponent(d.id)}`;
    return <div key={d.id} className="line">
      <span>{d.title}<small style={{ display: "block" }}>Shared {dmy(d.createdAt.slice(0, 10))} · {(d.size / 1048576).toFixed(1)} MB</small></span>
      <span className="acct"><a className="btn" href={url} target="_blank" rel="noopener">View</a><a className="btn" href={url + "?download=1"}>Download</a></span>
    </div>;
  })}</div>;
}

function Updates({ j }) {
  return <div className="card">{j.updates.length ? j.updates.map((u) => <div key={u.id} className="line"><span>{u.t}</span><small>{dmy(u.d)}</small></div>) : <p className="m" style={{ margin: 0 }}>No updates yet.</p>}</div>;
}

function Payments({ j }) {
  const [busy, setBusy] = useState(false);
  if (j.total == null) return <div className="card"><p className="m" style={{ margin: 0 }}>Payment details will appear here once your quotation is approved.</p></div>;
  const inv = j.invoice;
  const pdf = async () => {
    setBusy(true);
    try {
      const { makeDoc } = await import("../../lib/pdfQuote.js");
      const D = await makeDoc(inv.doc, true, inv.received);
      await saveFile(new Blob([await D.save()], { type: "application/pdf" }), `Invoice ${inv.doc.no}.pdf`.replace(/[^\w .-]/g, ""));
    } catch { toast("The PDF could not be made. Try again."); }
    setBusy(false);
  };
  return <>
    <div className="tiles">
      <div className="hero"><small>Balance due</small><b className="n">{rs(j.balance)}</b><div className="meter"><i style={{ width: `${j.total ? (j.received / j.total) * 100 : 0}%` }} /></div><small>{rs(j.received)} paid of {rs(j.total)}</small></div>
    </div>
    <H2>Payment schedule</H2>
    <div className="card">{j.payments.map((p) => <div key={p.name} className="line"><span>{p.name} {p.pct}%<small> {rs(p.amount)}</small></span>{TAG[p.status][1] ? <span className={"tag " + TAG[p.status][1]}>{TAG[p.status][0]}</span> : <small>{TAG[p.status][0]}</small>}</div>)}</div>
    <H2>Invoice</H2>
    {inv ? <div className="card">
      <div className="line"><span>Invoice {inv.doc.no}{inv.doc.rev ? " R" + inv.doc.rev : ""}<small style={{ display: "block" }}>Dated {dmy(inv.doc.date)}{inv.doc.expiry ? " · due " + dmy(inv.doc.expiry) : ""}</small></span><button className="p" disabled={busy} onClick={pdf}>{busy ? "Preparing…" : "Download PDF"}</button></div>
      {sumRows(inv.doc, inv.totals).map(([a, b]) => <div key={a} className="line"><span>{a}</span><span>{b}</span></div>)}
      <div className="line"><span>Received</span><strong>{rs(inv.received)}</strong></div>
      <div className="line"><span>Balance due</span><strong>{rs(Math.max(0, inv.totals.t - inv.received))}</strong></div>
      {inv.doc.bank && <><H2>How to pay</H2><p style={{ whiteSpace: "pre-line", margin: 0 }}>{inv.doc.bank}</p><p className="m">Please quote invoice number {inv.doc.no} with your payment.</p></>}
    </div> : <div className="card"><p className="m" style={{ margin: 0 }}>Your invoice will appear here once it is issued.</p></div>}
  </>;
}

const TABS = [["overview", "Overview"], ["designs", "Designs"], ["updates", "Updates"], ["payments", "Invoices"]];

function Dashboard() {
  const [d, setD] = useState(null), [err, setErr] = useState(""), [pick, setPick] = useState(0), [tab, setTab] = useState("overview");
  const load = () => request("GET", "/api/client/overview").then((x) => { setD(x); setErr(""); }, (e) => e.status !== 401 && setErr(e.message));
  useEffect(() => { load(); addEventListener("focus", load); return () => removeEventListener("focus", load); }, []);
  if (err) return <div className="card"><p>{err}</p><button className="p" onClick={load}>Try again</button></div>;
  if (!d) return <p className="m pulse" role="status">Loading…</p>;
  const j = d.jobs[Math.min(pick, d.jobs.length - 1)];
  return <>
    <div className="hello"><div><h2>Welcome, {d.name.split(" ")[0]}</h2><small>{d.jobs.length ? "Here is where your project stands." : "Your project will appear here soon."}</small></div></div>
    {!j ? <div className="card"><p className="m" style={{ margin: 0 }}>We have not linked a project to your account yet. Please contact the studio.</p></div> : <>
      {d.jobs.length > 1 && <Seg value={String(pick)} options={d.jobs.map((x, i) => [String(i), x.title])} onChange={(v) => setPick(+v)} />}
      <div className="hero banner"><div><small>{j.stageName}</small><b className="n">{j.title}</b><small>{j.place}</small></div><Ring p={j.progress} /></div>
      <Seg value={tab} options={TABS} onChange={setTab} />
      {tab == "overview" ? <Overview j={j} /> : tab == "designs" ? <Designs j={j} /> : tab == "updates" ? <Updates j={j} /> : <Payments j={j} />}
    </>}
  </>;
}

export default function ClientApp() {
  useEffect(() => { document.title = "Client portal · L-Space Studio"; }, []);
  return <>
    <main>
      <header><img src={logoUrl} alt="L-Space" width="52" height="52" /><div><h1>L-Space Studio</h1><small>Client portal</small></div><Account /></header>
      <div id="view" className="enter">
        <Routes>
          <Route path="dashboard" element={<Dashboard />} />
          <Route path="*" element={<Navigate to="/client/dashboard" replace />} />
        </Routes>
      </div>
    </main>
    <Sheet />
    <Toast />
  </>;
}
