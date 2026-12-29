import { Fragment, useEffect, useRef } from "react";
import { useParams, Navigate } from "react-router-dom";
import { db, ui, useStore, commit, refresh } from "../store/db.js";
import { go } from "../lib/nav.js";
import { toast, saveFile, logoImg } from "../lib/fx.js";
import { H2, Ico, In, DateIn } from "../components/ui.jsx";
import { confirmDelete, openForm, DeleteButton } from "../components/Sheet.jsx";
import { dmy, today, short, inRs, calc, isProject, titleOf, jobSplit, quotesOf, planRows } from "../lib/core.js";
import { OPTS, dnum, dstr, dshort, overall, finished, okDate, normalise, phases, phaseOf, payPlan, schOpt, schFor, schView, schQuote, copyOption } from "../lib/schedule.js";
import { drawSch, schPdfDoc } from "../lib/chart.js";
import { openViewer } from "../components/Viewer.jsx";
import { schIcons, ICON_NAMES } from "../lib/icons.js";
import { newSch, openSch, later, setPhaseMoney, syncShares } from "../store/actions.jsx";
import { byClient } from "../lib/clients.js";
import { ClientGroup, NotStarted, ToProjects, projectsNote } from "../components/ClientGroup.jsx";
import { ShareBox } from "../components/Share.jsx";
import { GROUPS, typeOf, whoOf } from "../lib/biz.js";
import { offerUndo } from "../lib/undo.js";
import { editMember } from "./Team.jsx";
import { Docs } from "../components/Docs.jsx";

export function ScheduleList() {
  const { jobs } = useStore();
  const l = byClient(jobs.map((j, i) => ({ j, i })).filter(({ j }) => j.sch || isProject(j)));
  return <>
    <ToProjects />
    <div className="row"><H2 style={{ margin: 0 }}>Work schedules</H2><button className="p" onClick={() => newSch()}>+ New schedule</button></div>
    <p className="m">Set the start and handover dates, adjust the works, then share one page with the client.</p>
    {l.length ? l.map((g) => <ClientGroup key={g.id} g={g} note={projectsNote(g.items.length)}>{g.items.map(({ j, i }) => !j.sch ? <NotStarted key={j.id} title={titleOf(j)} sub="No work schedule yet" action="+ Make schedule" onClick={() => newSch(i)} /> : <button key={j.id} className="card job" onClick={() => openSch(i)}>
      <strong>{titleOf(j)}</strong>{schOpt(j) && OPTS.filter((o) => o === schOpt(j) || (j.schAlts || []).some((s) => s.opt === o)).map((o) => <Fragment key={o}> <span className={"tag " + (o === schOpt(j) ? "Sent" : "")}>{o}</span></Fragment>)}<small style={{ display: "block" }}>{j.place ? j.place + " · " : ""}{dmy(j.sch.start)} to {dmy(j.sch.end)}</small><small style={{ display: "block" }}>{overall(j.sch)}% complete</small>
    </button>)}</ClientGroup>) : <div className="card">No schedules yet.</div>}
  </>;
}

function HowCalc({ s }) {
  const l = s.tasks, days = s.mode == "days", w = (t) => (days ? dnum(t.to) - dnum(t.from) + 1 : 1), total = l.reduce((a, t) => a + w(t), 0), sum = l.reduce((a, t) => a + w(t) * t.done, 0) / 100;
  if (s.mode == "own") return <p>You set this figure yourself. {finished(s)} of {l.length} works are marked 100%.</p>;
  const done = l.filter((t) => t.done > 0);
  return <>
    {done.length ? done.map((t, k) => <div key={k} className="row"><span>{t.name}{t.from > today() && <> <small>(starts later, check this)</small></>}</span><span>{days ? w(t) + " days × " : ""}{t.done}%</span></div>) : <p>No work has a completed % yet.</p>}
    <p><small>{l.filter((t) => !t.done).length} works are at 0%.</small></p>
    <p><b>{+sum.toFixed(1)} ÷ {total} {days ? "days" : "works"} = {overall(s)}%</b></p>
  </>;
}

const ids = new WeakMap(); let nid = 0;
const keyOf = (t) => { if (!ids.has(t)) ids.set(t, ++nid); return ids.get(t); };

function applySch(s, msg = "Chart updated") { normalise(s); commit(); toast(msg); }

function PhaseCard({ s, j, job, sj }) {
  const l = phases(s);
  if (!l.length) return null;
  /** Undo for a change to the phases: their dates and shares, the payment split and the phase each payment is for. */
  const undoable = (text) => {
    const keep = ["ph", "p2", "p3", "pay", "start", "end"], was = keep.map((k) => s[k]), docs = [job.inv, ...quotesOf(job).map((x) => x.q)].filter(Boolean).map((d) => [d, d.split, d.terms, d.altTerms]), ph = (job.pay || []).map((p) => [p, p.ph]), fix = job.inv?.fix && [...job.inv.fix];
    const put = (o, k, v) => { if (v === undefined) delete o[k]; else o[k] = v; };
    return () => offerUndo(text, () => { keep.forEach((k, n) => put(s, k, was[n])); docs.forEach(([d, sp, t, at]) => { put(d, "split", sp); put(d, "terms", t); put(d, "altTerms", at); }); ph.forEach(([p, v]) => put(p, "ph", v)); if (job.inv) put(job.inv, "fix", fix); });
  };
  const setPhase = (i, side, v) => {
    if (!v) return;
    const L = phases(s).map((p) => [p.f, p.t]), d = dnum(v);
    L[i][side] = d;
    if (L[i][1] < L[i][0]) L[i][1 - side] = d;
    for (let k = i + 1; k < L.length; k++) { if (k == i + 1 && !(side == 1 || L[k][0] <= L[i][1])) break; L[k][0] = L[k - 1][1] + 1; if (L[k][1] < L[k][0]) L[k][1] = L[k][0]; }
    for (let k = i - 1; k >= 0; k--) { if (k == i - 1 && !(side == 0 || L[k][1] >= L[i][0])) break; L[k][1] = L[k + 1][0] - 1; if (L[k][0] > L[k][1]) L[k][0] = L[k][1]; }
    const undo = undoable("Phase dates changed");
    s.ph = L.map((p) => p.map(dstr));
    applySch(s, "Phases updated"); undo();
  };
  const end = l.at(-1).t, w = s.tasks, first = w.length ? Math.min(...w.map((t) => dnum(t.from))) : l[0].f, last = w.length ? Math.max(...w.map((t) => dnum(t.to))) : end, out = first < l[0].f || last > end;
  // Phase payments follow the phases: a new phase gets 0% (set it in Phase payments), a removed phase's share moves to its neighbour.
  const pay = () => [...payPlan(j).pct];
  const addPhase = () => {
    const L = l.map((p) => [p.f, p.t]), len = Math.max(1, end - L.at(-1)[0] + 1), pc = pay(), undo = undoable("Phase added");
    L.push([end + 1, end + len]); pc.push(0);
    // Payments named by milestone keep their phase when the number of phases changes.
    if (s === job.sch) (job.pay || []).forEach((p) => { const k = phaseOf(p, l.length); if (k >= 0) p.ph = k; });
    s.ph = L.map((p) => p.map(dstr)); s.pay = pc;
    applySch(s, "Phase " + L.length + " added after Phase " + (L.length - 1)); undo();
  };
  const removePhase = (i) => {
    if (l.length < 2) return;
    const L = l.map((p) => [p.f, p.t]), pc = pay(), k = i ? i - 1 : 1, undo = undoable("Phase " + (i + 1) + " removed");
    if (i) L[i - 1][1] = L[i][1]; else L[1][0] = L[0][0];
    pc[k] += pc[i]; L.splice(i, 1); pc.splice(i, 1);
    if (s === job.sch && job.inv?.fix?.length === l.length) job.inv.fix = job.inv.fix.filter((_, x) => x !== i);
    if (s === job.sch) (job.pay || []).forEach((p) => { let x = phaseOf(p, l.length); if (x < 0) return; if (x === i) x = k; p.ph = x > i ? x - 1 : x; });
    s.ph = L.map((p) => p.map(dstr)); s.pay = pc.map((v) => Math.round(v * 100) / 100);
    syncShares(sj, s); applySch(s, "Phase removed"); undo();
  };
  const equal = () => {
    const n = l.length, a = l[0].f, total = end - a + 1, undo = undoable("Phases split equally");
    if (n == 3 && !s.pay) { delete s.ph; delete s.p2; delete s.p3; applySch(s, "Split into three equal phases"); undo(); return; }
    s.ph = Array.from({ length: n }, (_, k) => [a + Math.floor((total * k) / n), a + Math.floor((total * (k + 1)) / n) - 1]).map((p) => p.map(dstr));
    applySch(s, "Split into " + n + " equal phases"); undo();
  };
  return <div className="card" id="phcard">
    <small>Project phases</small>
    {l.map((p, i) => <div key={i}>
      <div className="row"><strong>{p.name}</strong><span>{p.t - p.f + 1} {p.t > p.f ? "days" : "day"}{l.length > 1 && <> <button type="button" className="x" aria-label={"Remove " + p.name} onClick={() => removePhase(i)}>✕</button></>}</span></div>
      <div className="grid">
        <label>Start<DateIn value={dstr(p.f)} onCommit={(v) => setPhase(i, 0, v)} /></label>
        <label>End<DateIn value={dstr(p.t)} onCommit={(v) => setPhase(i, 1, v)} /></label>
      </div>
    </div>)}
    {out && <p><strong>Some works fall outside the phases. Works run {dshort(first)} to {dshort(last)}.</strong></p>}
    <p className="row"><button className="p" onClick={addPhase}>+ Add phase</button><button onClick={equal}>Split equally</button></p>
  </div>;
}

function PayCard({ j, job, sj }) {
  const l = phases(j.sch);
  if (!l.length) return null;
  const s = j.sch, main = s === job.sch, P = payPlan(j), q = schQuote(j), billed = main && (job.inv || job.q) && P.sum == 100 && jobSplit(job).join() !== P.pct.join() ? jobSplit(job) : null;
  const setPay = (k, i, v) => {
    const n = Math.max(0, Math.round((+v || 0) * 100) / 100);
    if (k == "rec") { setPhaseMoney(sj, i, n); return; }
    if (k == "pay" && main && job.inv && planRows(job)[i]?.lock && jobSplit(job).length == l.length) { toast("This part is fully paid, so it keeps its share"); refresh(); return; }
    if (k == "value") { if (v === "" || !n) delete s.value; else s.value = n; }
    else { const L = [...P.pct]; L[i] = Math.min(100, n); s.pay = L; if (syncShares(sj, s)) { applySch(s, "Shares updated here and in Billing"); return; } }
    applySch(s, "Payments updated");
  };
  const row = (a, b) => <div className="row"><span>{a}</span><strong>{b}</strong></div>;
  return <div className="card">
    <small>Phase payments (shown on the chart)</small>
    {s.value != null ? <p><small>You typed this value yourself.{q && calc(q).t > 0 ? ` ${q.no} says ${inRs(calc(q).t)}, and the project uses that. Clear this box to use it here too.` : " The project uses it until there is a quotation."}</small></p> : q ? <p><small>Value from {q.no}{!job.inv && j.schLabel ? ` (${j.schLabel})` : ""}: {inRs(calc(q).t)}</small></p> : j.schLabel ? <p><small>There is no {j.schLabel} quotation for this project yet. Type the value, or make that quotation and it fills in here.</small></p> : null}
    <label>Project value ₹ (incl. GST)<In type="number" min="0" step="any" value={P.total || ""} placeholder="Type the agreed amount" onCommit={(v) => setPay("value", 0, v)} /></label>
    {l.map((p, i) => <div key={i}>
      {i > 0 && <hr />}
      <div className="row"><strong>{p.name}</strong><span>{P.total ? inRs(P.due[i]) + " to release" : "Enter value"}</span></div>
      <div className="grid">
        <label>Share %<In type="number" min="0" max="100" step="any" value={P.pct[i]} onCommit={(v) => setPay("pay", i, v)} /></label>
        {main && <label>Amount received ₹<In key={P.rec.join()} type="number" min="0" step="any" value={P.rec[i] || ""} placeholder="0" onCommit={(v) => setPay("rec", i, v)} /></label>}
      </div>
      {P.total && P.due[i] ? row("Balance for " + p.name, P.bal[i] ? inRs(P.bal[i]) : "Paid in full") : P.total ? <p><small>Set a share % for {p.name}, or remove it.</small></p> : null}
    </div>)}
    <hr />
    {main ? <p><small>What you enter here is saved as a payment. It shows in the project's payments, Business and the invoice. The client sees it after "Share update" on the invoice.</small></p> : <p><small>Money received is entered on the {schOpt(job)} schedule, the one in use for this project.</small></p>}
    {billed && <p><small>Billing splits this project {billed.join(" / ")}. Change a share here and Billing follows.</small></p>}
    {row("Total received", inRs(P.got))}
    {P.total ? row("Balance to collect", inRs(P.balance)) : null}
    {P.extra ? row("Received above project value", inRs(P.extra)) : null}
    {P.moved && <p><small>Money received is set against the oldest unpaid phase first, so any extra carries forward.</small></p>}
    {P.sum != 100 && <p><strong>The shares add up to {P.sum}%, not 100%. Billing follows once they do.</strong></p>}
  </div>;
}

function CopyCard({ j, sj, replace }) {
  const l = db.jobs.map((x, i) => [x, i]).filter(([x, i]) => i != sj && x.sch?.tasks.length);
  if (!l.length && !j.sch.before) return null;
  const copyWorks = () => {
    const from = db.jobs[+ui.copyFrom];
    if (ui.copyFrom === "" || !from?.sch) { toast("Choose a client to copy from"); return; }
    const s = j.sch, src = from.sch.tasks, first = Math.min(...src.map((t) => dnum(t.from))), move = dnum(ui.copyStart || s.start) - first, { before, ...old } = s;
    s.before = JSON.parse(JSON.stringify(old));
    s.tasks = src.map((t) => ({ name: t.name, from: dstr(dnum(t.from) + move), to: dstr(dnum(t.to) + move), done: 0, ...(t.ic ? { ic: t.ic } : {}) }));
    delete s.ph; delete s.p2; delete s.p3; delete s.own; if (s.mode == "own") delete s.mode;
    ui.copyFrom = ui.copyStart = "";
    applySch(s, src.length + " works copied");
  };
  return <div className="card">
    <small>Same works as another client</small>
    {l.length > 0 && <>
      <label>Copy works from<select defaultValue={ui.copyFrom} onChange={(e) => (ui.copyFrom = e.target.value)}><option value="">Choose a client</option>{l.map(([x, i]) => <option key={i} value={i}>{short(x.name)} ({x.sch.tasks.length} works)</option>)}</select></label>
      <label>Start these works on<DateIn value={ui.copyStart || j.sch.start} onCommit={(v) => (ui.copyStart = v)} /></label>
      <button className="p" onClick={copyWorks}>Copy works</button>
      <p><small>Work names, order, durations and gaps are copied. Progress starts at 0%. Payments are not copied.</small></p>
    </>}
    {j.sch.before && <button onClick={() => { const b = j.sch.before; replace(b); applySch(b, "Copy undone"); }}>Undo copy</button>}
  </div>;
}

/** High, Mid and Low: each has its own works, dates, phases and payments. One of them is the project's schedule. */
function OptionCard({ job, s, show }) {
  const now = schOpt(job), alts = job.schAlts || [], at = s === job.sch ? now : s.opt;
  const pick = (o) => {
    if (o === at) return;
    if (!now) { job.sch.opt = o; commit(); toast("This is now the " + o + " schedule"); offerUndo("Marked as " + o, () => { if (!job.schAlts?.length) delete job.sch.opt; }); return; }
    if (o === now || alts.some((x) => x.opt === o)) { show(o); return; }
    openForm(`Add a ${o} schedule?`, <p>It starts with the works, dates and payment shares of the {at} schedule, at 0% progress. Then change what is different. The {at} schedule stays as it is.</p>, () => {
      job.sch.opt = now; // from here on it no longer follows the quotation's option
      const c = copyOption(s, o);
      (job.schAlts ||= []).push(c); show(o); toast(o + " schedule added");
    });
  };
  const use = () => openForm(`Use the ${at} schedule?`, <p>The project will follow the {at} schedule. The client keeps seeing the shared one until you press Share update. The {now} schedule is kept. Money already received stays with the project.</p>, () => {
    const old = job.sch, k = alts.indexOf(s);
    if (k < 0) return;
    alts[k] = old; job.sch = s; show(at); toast(at + " is now the project's schedule");
  });
  return <div className="card opt-row" id="schopt">
    <div className="row"><b>Options</b><div className="pill-list">{OPTS.map((o) => { const there = o === now || alts.some((x) => x.opt === o); return <button key={o} type="button" className={o === at ? "on" : ""} aria-pressed={o === at} onClick={() => pick(o)}>{now && !there ? "+ " : ""}{o}</button>; })}</div></div>
    {!now ? <p><small>Choose which option this schedule is for. Then you can add the others.</small></p>
      : s === job.sch ? <p><small>In use for this project{alts.length ? "" : ". Tap another option to add its schedule"}.</small></p>
        : <p className="row"><small>Not in use. The project follows the {now} schedule.</small><button type="button" onClick={use}>Use {at} for the project</button></p>}
  </div>;
}

const schName = (j) => (j.name.replace("Sample: ", "") + " work schedule" + (j.schLabel ? " " + j.schLabel : "")).replace(/[^\w -]/g, "");
const previewSch = (j) => { if (!j.sch.tasks.length) { toast("Add at least one work first"); return; } openViewer({ title: "Work schedule", name: schName(j) + ".pdf", load: () => schPdfDoc(j) }); };
async function exportSch(j, kind) {
  if (!j.sch.tasks.length) { toast("Add at least one work first"); return; }
  if (phases(j.sch).length && payPlan(j).sum != 100) { toast("Payment shares must add up to 100%"); return; }
  try {
    const base = schName(j);
    let blob, name;
    if (kind == "png") { blob = await new Promise((r) => drawSch(j, 4).toBlob(r, "image/png")); name = base + ".png"; }
    else {
      blob = new Blob([await (await schPdfDoc(j)).save()], { type: "application/pdf" }); name = base + ".pdf";
    }
    await saveFile(blob, name);
    toast("Schedule saved");
  } catch (e) { toast("Not saved. Try again"); }
}

/** Drag ⠿ to reorder works. Cards move in the DOM while dragging; React's order is restored before the state changes. */
function dragWork(ev, s) {
  if (ev.button > 0) return;
  ev.preventDefault();
  const card = ev.currentTarget.closest(".wk"), box = card.parentNode, start = [...box.querySelectorAll(":scope>.wk")];
  let y = ev.clientY, run = true;
  card.classList.add("drag");
  const place = () => {
    const others = [...box.querySelectorAll(":scope>.wk")].filter((c) => c !== card), next = others.find((c) => { const r = c.getBoundingClientRect(); return y < r.top + r.height / 2; });
    if (next) { if (card.nextElementSibling !== next) box.insertBefore(card, next); }
    else if (others.length && others.at(-1).nextElementSibling !== card) others.at(-1).after(card);
  };
  const move = (e) => { y = e.clientY; place(); };
  const scroll = () => { if (!run) return; const d = y < 90 ? -9 : y > innerHeight - 130 ? 9 : 0; if (d) { scrollBy(0, d); place(); } requestAnimationFrame(scroll); };
  const end = () => {
    run = false;
    removeEventListener("pointermove", move); removeEventListener("pointerup", end); removeEventListener("pointercancel", end);
    card.classList.remove("drag");
    const order = [...box.querySelectorAll(":scope>.wk")].map((c) => +c.dataset.i);
    const anchor = start.at(-1).nextSibling;
    for (const c of start) box.insertBefore(c, anchor);
    if (order.some((n, i) => n !== i)) { s.tasks = order.map((n) => s.tasks[n]); applySch(s, "Order updated"); }
  };
  addEventListener("pointermove", move); addEventListener("pointerup", end); addEventListener("pointercancel", end);
  scroll();
}

export function ScheduleDetail() {
  const { jobs } = useStore();
  const sj = +useParams().id, job = jobs[sj], fromP = !!job && isProject(job), home = fromP ? "/projects/" + sj : "/schedule";
  const list = useRef();
  useEffect(() => { if (!(logoImg.complete && logoImg.naturalWidth)) { const f = () => refresh(); logoImg.addEventListener("load", f); return () => logoImg.removeEventListener("load", f); } }, []);
  if (!job?.sch) return <Navigate to="/schedule" replace />;
  const s = schFor(job, ui.schOpt), j = schView(job, s);
  const show = (o) => { ui.schOpt = o; ui.sday = null; refresh(); };
  /** Puts another version of the shown schedule in its place. */
  const replace = (v) => { if (s.opt) v.opt = s.opt; if (s === job.sch) job.sch = v; else job.schAlts[job.schAlts.indexOf(s)] = v; };
  normalise(s);
  const day = ui.sday || (today() >= s.start && today() <= s.end ? today() : s.start), on = s.tasks.filter((t) => t.from <= day && t.to >= day);
  const icons = schIcons(s.tasks);
  const setTask = (i, k, v) => {
    const t = s.tasks[i];
    if (k == "done") t.done = Math.max(0, Math.min(100, +v || 0));
    else if (k == "name") t.name = v;
    else if (k == "who") t.who = v;
    else if (okDate(v)) { t[k] = v; if (t.from > t.to) t[k == "from" ? "to" : "from"] = v; }
    normalise(s); commit();
  };
  const shiftWork = (i, d) => {
    const l = s.tasks, k = i + d;
    if (k < 0 || k >= l.length) return;
    [l[i], l[k]] = [l[k], l[i]];
    applySch(s, "Order updated");
    setTimeout(() => list.current?.querySelectorAll(".grip")[k]?.focus());
  };
  const remove = () => {
    const alts = job.schAlts || [], main = s === job.sch, name = alts.length ? j.schLabel + " schedule" : "schedule", next = main && alts[0];
    confirmDelete({
      title: `Delete ${alts.length ? name : "work schedule"}?`,
      text: `The ${name} for ${short(j.name)} (${s.tasks.length} works) will be removed. ${next ? `The ${next.opt} schedule is then used for the project.` : "The project stays."}`,
      yes: "Delete schedule",
      onYes: () => {
        const put = (sch, list) => { job.sch = sch; if (list.length) job.schAlts = list; else delete job.schAlts; };
        const was = job.sch, list = [...alts];
        const undo = () => offerUndo("Schedule deleted", () => put(was, list));
        if (!alts.length) { later(() => go(home), () => { delete job.sch; undo(); }); return; }
        put(main ? next : was, main ? list.slice(1) : list.filter((x) => x !== s));
        ui.schOpt = ui.sday = null; commit(); undo();
      },
    });
  };
  const chart = drawSch(j).toDataURL("image/png");
  return <>
    <button onClick={() => { ui.sday = ui.schOpt = null; go(home); }}>← {fromP ? titleOf(job) : "All schedules"}</button>
    <H2 text={titleOf(j)}>{titleOf(j)} <small>{[short(j.name), j.place].filter((t, k, l) => t && t !== titleOf(j) && l.indexOf(t) === k).join(" · ")}</small></H2>
    <OptionCard job={job} s={s} show={show} />
    <Fragment key={j.schLabel}>
    <div className="card"><small>Project dates, taken from your works</small><b className="n" id="schrange" style={{ fontSize: 20 }}>{dmy(s.start)} to {dmy(s.end)}</b></div>
    {s === job.sch && <ShareBox j={job} kind="schedule" />}
    <CopyCard j={j} sj={sj} replace={replace} />
    <PhaseCard s={s} j={j} job={job} sj={sj} />
    <PayCard j={j} job={job} sj={sj} />
    <div className="card">
      <label>Overall completed is based on<select value={s.mode || "works"} onChange={(e) => { s.mode = e.target.value; if (s.mode == "own" && s.own == null) s.own = 0; commit(); }}>
        {[["works", "Number of works (each counts equally)"], ["days", "Days (longer works count more)"], ["own", "My own figure"]].map(([v, n]) => <option key={v} value={v}>{n}</option>)}
      </select></label>
      {s.mode == "own" && <label>Overall completed %<In type="number" min="0" max="100" value={s.own} onCommit={(v) => { s.own = Math.max(0, Math.min(100, Math.round(+v || 0))); commit(); }} /></label>}
      <details><summary id="schsum">Overall {overall(s)}% · how is it worked out?</summary><div id="schhow"><HowCalc s={s} /></div></details>
    </div>
    <button type="button" className="sch-page" onClick={() => previewSch(j)}><img id="schimg" alt={`Work schedule chart for ${short(j.name)}. Opens it full screen`} src={chart} /></button>
    <p><button onClick={() => previewSch(j)}>Preview</button> <button className="p" onClick={() => exportSch(j, "png")}>Download image</button> <button className="p" onClick={() => exportSch(j, "pdf")}>Download PDF</button></p>
    <div className="card">
      <label>What happens on<DateIn value={day} onCommit={(v) => { ui.sday = v; commit(); }} /></label>
      {on.length ? on.map((t, k) => <div key={k} className="row"><span>{t.name}</span><strong>{t.done}%</strong></div>) : <small>No work planned on this date.</small>}
    </div>
    <H2>Works and progress</H2>
    <p className="m">The chart updates as you change a work. Drag ⠿ to change the order.</p>
    <div ref={list}>
      {s.tasks.map((t, i) => <div key={keyOf(t)} className="card wk" data-i={i}>
        <div className="row" style={{ flexWrap: "nowrap" }}>
          <button className="grip" aria-label={`Drag to reorder ${t.name}. Arrow keys also move it`} onPointerDown={(e) => dragWork(e, s)} onKeyDown={(e) => { if (e.key == "ArrowUp" || e.key == "ArrowDown") { e.preventDefault(); shiftWork(i, e.key == "ArrowUp" ? -1 : 1); } }}>⠿</button>
          <In aria-label="Work name" value={t.name} onCommit={(v) => setTask(i, "name", v)} />
          <button aria-label="Remove work" onClick={() => { s.tasks.splice(i, 1); applySch(s, "Work removed"); }}>✕</button>
        </div>
        <div className="grid">
          <label>From<DateIn value={t.from} onCommit={(v) => setTask(i, "from", v)} /></label>
          <label>To<DateIn value={t.to} onCommit={(v) => setTask(i, "to", v)} /></label>
        </div>
        <div className="grid">
          <label>Completed % · <span className="days">{dnum(t.to) - dnum(t.from) + 1} days</span><In type="number" min="0" max="100" step="5" value={t.done} onCommit={(v) => setTask(i, "done", v)} /></label>
          <label><span className="lab"><Ico n={icons[i]} />Icon</span><select value={t.ic || ""} onChange={(e) => { t.ic = e.target.value; applySch(s, "Icon updated"); }}><option value="">Automatic</option>{Object.entries(ICON_NAMES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        </div>
        <label>Given to<select value={whoOf(t)} onChange={(e) => { const v = e.target.value, g = v.startsWith("+") && v.slice(1); if (g) { e.target.value = whoOf(t); editMember(null, g, (n) => setTask(i, "who", n)); } else setTask(i, "who", v); }}><option value="">Not given yet</option>{GROUPS.map(([g, n]) => <optgroup key={g} label={n}>{db.team.filter((p) => typeOf(p) == g).map((p) => <option key={p.id || p.n} value={p.n}>{short(p.n)}{p.r ? ", " + p.r : ""}</option>)}<option value={"+" + g}>+ Add {g == "Employee" ? "an employee" : "a subcontractor"}</option></optgroup>)}</select></label>
      </div>)}
    </div>
    <button onClick={() => { s.tasks.push({ name: "New work", from: s.end, to: s.end, done: 0 }); applySch(s, "Work added at the bottom"); }}>+ Add work</button> <button className="p" onClick={() => applySch(s)}>Update chart</button>
    </Fragment>
    {j.id && <Docs section="schedule" jobId={j.id} title="Meeting and activity documents" cats={["Meeting", ...new Set(s.tasks.map((t) => t.name).filter(Boolean))]} hint="Pick the meeting or work the PDF belongs to, then upload. Minutes, approvals, method statements…" />}
    <p className="delrow"><DeleteButton onClick={remove}>Delete this {job.schAlts?.length ? j.schLabel + " " : ""}schedule</DeleteButton></p>
  </>;
}
