// Team workspace: only the projects a team member is on and their tasks.
// The server builds this view (GET /api/team/overview) and checks every change, so nothing else is ever sent here.
import { useEffect, useState, useSyncExternalStore } from "react";
import { Routes, Route, useNavigate, useLocation, useParams } from "react-router-dom";
import { request } from "../../lib/auth.js";
import { logoUrl, toast, party } from "../../lib/fx.js";
import { dmy, today } from "../../lib/core.js";
import { startVoiceBar } from "../../components/voiceBar.js";
import { Sheet } from "../../components/Sheet.jsx";
import { Toast } from "../../components/Toast.jsx";
import { Account } from "../../components/Account.jsx";
import { H2, JobTitle, Ring, Ico } from "../../components/ui.jsx";
import NotFound from "../NotFound.jsx";
import Daily from "../Daily.jsx";

/* ---------- data ---------- */
let data = null, err = "";
const subs = new Set();
const emit = () => subs.forEach((f) => f());
async function load() {
  try { data = await request("GET", "/api/team/overview"); err = ""; }
  catch (e) { if (e.status !== 401) err = e.message; }
  emit();
}
const useTeam = () => { useSyncExternalStore((cb) => { subs.add(cb); return () => subs.delete(cb); }, () => data); return { data, err }; };

async function setTask(job, t, done) {
  t.done = done; emit(); // show it at once
  try {
    await request("POST", `/api/team/jobs/${encodeURIComponent(job.id)}/tasks/${t.k}`, { done });
    if (done && job.tasks.filter((x) => x.mine).every((x) => x.done)) { party(); toast("All your tasks here are done!"); }
  } catch (e) { toast(e.message); }
  load();
}

async function addDiary(e, job) {
  e.preventDefault();
  const input = e.target.querySelector("textarea");
  try { await request("POST", `/api/team/jobs/${encodeURIComponent(job.id)}/diary`, { text: input.value }); input.value = ""; toast("Diary updated"); load(); }
  catch (x) { toast(x.message); }
}

/* ---------- screens ---------- */
function TaskRow({ job, t, showJob }) {
  return <label className="line check">
    <input type="checkbox" checked={t.done} disabled={!t.mine} onChange={(e) => setTask(job, t, e.target.checked)} aria-label={t.t} />
    <span className={t.done ? "done" : ""}>{t.t}<small> {showJob ? job.title + " · " : ""}{t.mine ? "You" : t.who}{t.due ? " · " + dmy(t.due) : ""}{t.mine && !t.done && t.due && t.due < today() ? " · overdue" : ""}</small></span>
  </label>;
}

function TeamHome() {
  const { data } = useTeam(), navigate = useNavigate(), h = new Date().getHours();
  const mine = data.jobs.flatMap((job) => job.tasks.filter((t) => t.mine && !t.done).map((t) => ({ job, t }))).sort((a, b) => (a.t.due || "9").localeCompare(b.t.due || "9"));
  return <>
    <div className="hello"><div><h2>{h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening"}, {data.member}</h2><small>{mine.length ? `${mine.length} open task${mine.length > 1 ? "s" : ""} for you` : "All clear. Nice work."}</small></div></div>
    <button className="p dw-go" onClick={() => navigate("/daily")}><Ico n="camera" />Upload today's photos and videos</button>
    <H2>My tasks</H2>
    <div className="card">{mine.length ? mine.map(({ job, t }) => <TaskRow key={job.id + t.k} job={job} t={t} showJob />) : <p className="m">Nothing pending.</p>}</div>
    <H2>My projects</H2>
    <ProjectCards jobs={data.jobs} navigate={navigate} />
  </>;
}

const ProjectCards = ({ jobs, navigate }) => <div className="cards">{jobs.length ? jobs.map((j) => (
  <button key={j.id} className="card job" onClick={() => navigate("/work/" + encodeURIComponent(j.id))}>
    <span className="row" style={{ flexWrap: "nowrap" }}><Ring p={j.progress} /><span style={{ flex: 1 }}><JobTitle>{j.title}</JobTitle><small style={{ display: "block" }}>{j.client} · {j.stageName}</small></span></span>
  </button>
)) : <p className="m">No projects are assigned to you yet.</p>}</div>;

function TeamProjects() {
  const { data } = useTeam(), navigate = useNavigate();
  return <><H2>My projects</H2><ProjectCards jobs={data.jobs} navigate={navigate} /></>;
}

function TeamProject() {
  const { data } = useTeam(), navigate = useNavigate(), { id } = useParams();
  const j = data.jobs.find((x) => x.id === id);
  if (!j) return <NotFound inline />;
  const done = j.tasks.filter((t) => t.done).length;
  return <>
    <button onClick={() => navigate("/work")}>← My projects</button>
    <div className="hero banner"><div><small>{j.client} · {j.stageName}</small><b className="n">{j.title}</b><small>{j.place}</small></div><Ring p={j.progress} /></div>
    <H2 text={`Tasks ${done}/${j.tasks.length}`}>Tasks <small>{done} of {j.tasks.length} done</small></H2>
    <div className="card">{j.tasks.length ? j.tasks.map((t) => <TaskRow key={t.k} job={j} t={t} />) : <p className="m">No tasks yet.</p>}
      <p className="m" style={{ marginBottom: 0 }}>You can tick tasks assigned to you.</p></div>
    {j.schedule && <>
      <H2>Work schedule</H2>
      <div className="card works">
        <p className="m" style={{ marginTop: 0 }}>{dmy(j.schedule.start)} to {dmy(j.schedule.end)} · {j.schedule.progress}% done</p>
        {j.schedule.works.map((w, n) => <div key={n} className="line"><span style={{ flex: 1 }}>{w.name}<div className="work-bar"><i style={{ width: w.done + "%" }} /></div></span><small>{dmy(w.from)} – {dmy(w.to)}</small></div>)}
      </div>
    </>}
    <H2>Site diary</H2>
    <form className="card" onSubmit={(e) => addDiary(e, j)}>
      <label>What happened on site?<textarea rows={2} required maxLength={1000} placeholder="False ceiling framing done" /></label>
      <button className="p">Add update</button>
      <p className="m">The studio decides which updates the client sees.</p>
      {j.diary.map((l) => <div key={l.id} className="line"><span>{l.t}{l.by && <small> · {l.by}</small>}</span><small>{dmy(l.d)}</small></div>)}
    </form>
  </>;
}

/* ---------- frame ---------- */
const NAV = [["Home", "/", "home"], ["Projects", "/work", "projects"], ["Daily", "/daily", "camera"]];

export default function TeamApp() {
  const { data: d, err: e } = useTeam(), navigate = useNavigate(), { pathname } = useLocation();
  useEffect(() => { document.title = "LSPACE Studio"; startVoiceBar(); load(); const t = setInterval(load, 30000); addEventListener("focus", load); return () => { clearInterval(t); removeEventListener("focus", load); }; }, []);
  useEffect(() => { scrollTo(0, 0); }, [pathname]);
  const at = pathname.startsWith("/work") ? "Projects" : pathname.startsWith("/daily") ? "Daily" : "Home";
  return <>
    <main>
      <header><img src={logoUrl} alt="L-Space" width="52" height="52" /><div><h1>LSPACE Studio</h1><small>Team workspace</small></div><Account /></header>
      <div id="view" className="enter" key={pathname}>
        {!d ? (e ? <div className="card"><p>{e}</p><button className="p" onClick={load}>Try again</button></div> : <p className="m pulse">Loading…</p>) :
          <Routes>
            <Route index element={<TeamHome />} />
            <Route path="work" element={<TeamProjects />} />
            <Route path="work/:id" element={<TeamProject />} />
            <Route path="daily" element={<Daily />} />
            <Route path="*" element={<NotFound inline />} />
          </Routes>}
      </div>
    </main>
    <nav id="nav">{NAV.map(([t, p, ic]) => <button key={t} className={t == at ? "on" : ""} onClick={() => navigate(p)}><b aria-hidden="true"><Ico n={ic} /></b>{t}</button>)}</nav>
    <Sheet />
    <Toast />
  </>;
}
