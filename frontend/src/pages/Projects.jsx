import { useParams, Navigate } from "react-router-dom";
import { db, ui, useStore, commit } from "../store/db.js";
import { go } from "../lib/nav.js";
import { toast, party } from "../lib/fx.js";
import { H2, JobTitle, Ring, Seg, In } from "../components/ui.jsx";
import { titleOf, STAGES, jobSplit, splitNames, K, rs, dmy, short, totals, paid, spentOn, live, todo, pct, dueIn, today, isProject } from "../lib/core.js";
import { byClient, clientName } from "../lib/clients.js";
import { ClientGroup, projectsNote } from "../components/ClientGroup.jsx";
import { openClient } from "./Clients.jsx";
import { stageBack, newQuoteForm, openP, openQ, openI, convert, record, undoRecord, newTask, newBill, openSch, deleteJob, removeAt } from "../store/actions.jsx";
import { DeleteButton, confirmDelete } from "../components/Sheet.jsx";
import { useLogins } from "../lib/logins.js";
import { newClient } from "./Logins.jsx";
import { openSharing } from "./Sharing.jsx";
import { Docs } from "../components/Docs.jsx";

/** One vendor bill row, used on project detail and Money > To pay. */
export function BillRow({ b }) {
  const { jobs } = db;
  return <div className="line">
    <span>{short(b.v)}<small style={{ display: "block" }}>{b.what || "Bill"} · {short(jobs[b.job]?.name || "")}{b.due ? " · due " + dmy(b.due) : ""}</small></span>
    <span style={{ textAlign: "right" }}><strong>{rs(b.a)}</strong><br />
      {b.paid ? <button onClick={() => { b.paid = false; commit(); }}>Paid ✓</button> : <button className="p" onClick={() => { b.paid = true; toast("Marked paid"); commit(); }}>Mark paid</button>}
      <br /><DeleteButton small onClick={() => confirmDelete({ title: "Delete bill?", text: `${short(b.name || b.v)} · ${rs(b.a)} will be removed from bill storage and the money totals.`, yes: "Delete bill", onYes: () => { const n = db.bills.indexOf(b); if (n >= 0) removeAt(db.bills, n, "Bill deleted"); ui.billSel = {}; } })}>Delete</DeleteButton>
    </span>
  </div>;
}

export function ProjectList() {
  const { jobs } = useStore();
  const F = { All: isProject, "Not approved": (j) => isProject(j) && j.stage < 4, "On site": live, "Handed over": (j) => j.stage >= 7 };
  if (!F[ui.seg.proj]) ui.seg.proj = "All";
  const shown = jobs.map((j, i) => ({ j, i })).filter(({ j }) => F[ui.seg.proj](j));
  return <>
    <div className="row"><H2 style={{ margin: 0 }}>Projects</H2><button className="p" onClick={() => openClient(null)}>+ New client</button></div>
    <Seg value={ui.seg.proj} options={Object.keys(F).map((k) => [k, k])} onChange={(v) => { ui.seg.proj = v; commit(); }} />
    {shown.length ? byClient(shown).map((g) => <ClientGroup key={g.id} g={g} note={projectsNote(g.items.length)}><div className="cards">{g.items.map(({ j, i }) => (
      <button key={j.id} className="card job" onClick={() => openP(i)}>
        <span className="row" style={{ flexWrap: "nowrap" }}>
          <span className="av">{short(j.name)[0] || "?"}</span>
          <span style={{ flex: 1 }}><JobTitle>{titleOf(j)}</JobTitle><small style={{ display: "block" }}>{[short(j.name), j.place].filter(Boolean).join(" · ")}</small></span>
          <span className="tag Sent">{j.stage < 1 ? "Not started" : STAGES[j.stage]}</span>
        </span>
        <span className="steps">{STAGES.slice(1).map((_, n) => <i key={n} className={n < j.stage ? "d" : ""} />)}</span>
      </button>
    ))}</div></ClientGroup>) : <p className="m">{jobs.length ? "No projects here yet." : "No projects yet. Add a client to start one."}</p>}
  </>;
}

function tick(i, k, v) {
  const l = todo(db.jobs[i]);
  l[k].done = v;
  if (v && l.every((t) => t.done)) { party(); toast("Every task done!"); }
  commit();
}

export function ProjectDetail() {
  const { jobs, bills } = useStore();
  const i = +useParams().id, j = jobs[i];
  if (!j) return <Navigate to="/projects" replace />;
  const T = totals(j), sp = spentOn(i);
  const next = j.stage < 2 ? [`Mark ${STAGES[j.stage + 1].toLowerCase()}`, () => { j.stage++; commit(); }] : j.stage < 4 ? (j.q ? ["Open quotation", () => openQ(i)] : ["Create quotation", () => newQuoteForm(i)]) : !j.inv && !j.q ? ["Create quotation", () => newQuoteForm(i)] : !j.inv ? ["Convert to invoice", () => convert(i)] : ["Open invoice", () => openI(i)];
  const back = stageBack(i);
  const mine = bills.filter((b) => b.job == i);
  return <>
    <button onClick={() => go("/projects")}>← All projects</button> <button className="p" onClick={() => openSch(i)}>Work schedule</button>
    <div className="hero banner"><div><small>{clientName(j)} · {j.stage < 1 ? "Not started" : STAGES[j.stage]}</small><b className="n">{titleOf(j)}</b><small>{j.place}</small></div><Ring p={Math.round((j.stage / 7) * 100)} /></div>
    <div className="row"><span className="acct"><button className="p" onClick={next[1]}>{next[0]}</button>{back && <button onClick={back.run} title="Take the last step back">↶ {back.label}</button>}</span>
      <span>{j.q && <button onClick={() => openQ(i)}>Quotation</button>} {j.stage >= 6 && j.stage < 7 && !dueIn(j) && <button onClick={() => { j.stage = 7; party(); commit(); }}>Hand over</button>}</span></div>
    <div className="tiles three">
      <div className="card tile"><small>Value</small><b>{K(T.t)}</b></div>
      <div className="card tile"><small>Received</small><b>{K(j.stage >= 4 ? paid(j) : 0)}</b></div>
      <div className="card tile"><small>Margin so far</small><b>{K(T.t ? T.t / 1.18 - sp : 0)}</b></div>
    </div>
    <H2>Client</H2>
    <div className="card"><label>Phone<In type="tel" value={j.phone || ""} placeholder="Add number" onCommit={(v) => { j.phone = v; commit(); }} /></label></div>
    {j.stage >= 4 && <>
      <H2>Payments</H2>
      <div className="card">{(() => { const sp = jobSplit(j), got = paid(j); let cum = 0, first = -1; const st = sp.map((p, k) => { cum += p; const d = j.stage >= 7 || got >= (T.t * cum) / 100 - 0.5; if (!d && first < 0) first = k; return d; }); return splitNames(sp.length).map((n, k) => {
        const done = st[k], now = k == first, part = now && T.t > 0 ? got - (T.t * sp.slice(0, k).reduce((a, b) => a + b, 0)) / 100 : 0, last = T.t > 0 && k == st.findLastIndex((d, x) => d && sp[x] > 0);
        return <div key={n} className="line"><span>{n} {jobSplit(j)[k]}%<small> {rs((T.t * jobSplit(j)[k]) / 100)}{part > 0.5 && <><br />{rs(part)} received, {rs((T.t * sp[k]) / 100 - part)} to go</>}</small></span>
          {done ? <span className="row" style={{ gap: 8, flexWrap: "nowrap" }}>{last && <button type="button" aria-label={`Undo: ${n} not received`} onClick={() => undoRecord(i, k)}>Undo</button>}<span className="tag Approved">Received</span></span> : now ? <button className="p" onClick={() => { record(i, k); party(); }}>Record</button> : <small>Later</small>}</div>;
      }); })()}</div>
      <H2 text={`Tasks ${pct(j)}%`}>Tasks <Ring p={pct(j)} /></H2>
      <div className="card">
        {!todo(j).length && <p className="m">No tasks available.</p>}{todo(j).map((t, k) => <label key={k} className="line check"><input type="checkbox" checked={!!t.done} onChange={(e) => tick(i, k, e.target.checked)} /><span className={t.done ? "done" : ""}>{t.t}<small> {short(t.who)} · {dmy(t.due)}</small></span></label>)}
        <p><button onClick={() => newTask(i)}>+ Add task</button></p>
      </div>
    </>}
    <H2>Vendor and subcontractor bills</H2>
    <div className="card">{mine.length ? mine.map((b, n) => <BillRow key={n} b={b} />) : <p className="m">No bills yet.</p>}<p><button onClick={() => newBill(i)}>+ Add bill</button></p></div>
    <H2>Site diary</H2>
    <form className="card" onSubmit={(e) => siteNote(e, i)}>
      <label>What happened on site?<input id="log" required placeholder="False ceiling framing done" /></label>
      <label className="line check"><input type="checkbox" name="share" defaultChecked /><span>Show this update to the client</span></label>
      <button className="p">Add update</button>
      {(j.log || []).map((l, n) => <div key={l.id || n} className="line diary-entry">
        <span>{l.t}<small> {dmy(l.d)}{l.by ? " · " + l.by : ""}{!l.site ? " · note" : ""}</small></span>
        <button type="button" className={l.client ? "p" : ""} aria-pressed={!!l.client} title={l.client ? "The client can see this. Tap to hide." : "Only the studio sees this. Tap to show the client."} onClick={() => { l.client = !l.client; if (l.client) l.site = true; commit(); }}>{l.client ? "Client sees" : "Share"}</button>
      </div>)}
    </form>
    {j.id && <Docs section="projects" jobId={j.id} all title="Documents" cats={["Agreement", "Drawing", "Site report", "Handover", "Other"]} hint="Every PDF for this project, including those added on its lead, designs, schedule and billing. Choose one or more PDFs, or drop them here." />}
    <Access j={j} />
    <p className="delrow"><DeleteButton onClick={() => deleteJob(i, "project", () => go("/projects"))}>Delete this project</DeleteButton></p>
  </>;
}

/** Site diary entry. Unlike conversation notes on the lead page, it is visible to the team, and to the client when shared. */
function siteNote(e, i) {
  e.preventDefault();
  const input = e.target.querySelector("#log");
  (db.jobs[i].log ||= []).unshift({ id: "l" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), t: input.value, d: today(), site: true, client: e.target.share.checked });
  input.value = "";
  toast("Diary updated"); commit();
}

/** Who can see this project: team logins (assigned here or through tasks) and client logins. */
function Access({ j }) {
  const { users } = useLogins();
  if (!users) return null;
  const team = users.filter((u) => u.role === "admin" || u.role === "team"), clients = users.filter((u) => u.role === "client" && u.jobIds.includes(j.id));
  const viaTask = (u) => (j.todo || []).some((t) => t.who === (u.member || u.name));
  const toggle = (u) => { const c = new Set(j.crew || []); c.has(u.id) ? c.delete(u.id) : c.add(u.id); j.crew = [...c]; commit(); };
  return <>
    <H2>Access</H2>
    <div className="card">
      <small>Assigned to this project. Admins see every project; team members see the ones they are on or have a task in.</small>
      <div className="pill-list" style={{ margin: "8px 0 14px" }}>
        {team.length ? team.map((u) => <button key={u.id} className={(j.crew || []).includes(u.id) ? "on" : ""} aria-pressed={(j.crew || []).includes(u.id)} onClick={() => toggle(u)}>{u.name}{u.role === "admin" ? " · admin" : ""}{viaTask(u) ? " · has tasks" : ""}</button>) : <span className="m">No team logins yet. Add them in People › Logins.</span>}
      </div>
      <small>Client portal</small>
      {clients.length ? clients.map((u) => <div key={u.id} className="line"><span>{u.name}<small> · {u.email}{u.active ? "" : " · disabled"} · {Object.values(u.share[j.id] || {}).filter(Boolean).length} of 8 categories shared</small></span><button onClick={() => { openSharing(u.id); go("/people"); }}>Sharing</button></div>)
        : <p className="row" style={{ margin: "6px 0 0" }}><span className="m">No client login for this project.</span><button onClick={() => newClient(j.id)}>+ Client login</button></p>}
    </div>
  </>;
}
