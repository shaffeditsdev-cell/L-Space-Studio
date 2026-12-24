// Client dashboard: a client-specific view of the LSPACE Studio dashboard. Same frame, dock, cards and icons
// as the studio app, filled only with what the admin has shared with this account.
// Everything comes from GET /api/client/overview, which the server builds from this client's shared projects and
// the categories switched on for each one. Nothing here can change data: the client API is read-only.
import { useEffect, useMemo, useSyncExternalStore, useState } from "react";
import { Routes, Route, Navigate, useNavigate, useLocation, useParams } from "react-router-dom";
import { request } from "../../lib/auth.js";
import { drawSch } from "../../lib/schedule.js";
import { logoUrl, logoImg, toast, saveFile } from "../../lib/fx.js";
import { dmy, rs, K, sumRows, OPTS } from "../../lib/core.js";
import { Sheet, showImg } from "../../components/Sheet.jsx";
import { Toast } from "../../components/Toast.jsx";
import { Account, AccountCard } from "../../components/Account.jsx";
import { useTheme, ThemeButton } from "../../lib/theme.jsx";
import "../../styles/overview.css";
import "../../styles/client.css";
import { H2, JobTitle, Ring, Seg, Ico } from "../../components/ui.jsx";

/* ---------- data: refreshed every 20 s and on focus, so sharing changes appear on every device ---------- */
let data = null, err = "";
const subs = new Set();
const emit = () => subs.forEach((f) => f());
async function load() {
  try { data = await request("GET", "/api/client/overview"); err = ""; }
  catch (e) { if (e.status !== 401) err = e.message; }
  emit();
}
const useClient = () => useSyncExternalStore((cb) => { subs.add(cb); return () => subs.delete(cb); }, () => data);

const fileUrl = (f) => "/api/client/files/" + encodeURIComponent(f.id);
const isImg = (f) => f.mime.startsWith("image/");
const Empty = ({ children }) => <div className="card"><p className="m" style={{ margin: 0 }}>{children}</p></div>;
const day = (s) => String(s || "").slice(0, 10);

/** Updates (site diary entries shared with the client) and announcements, newest first. */
function feed(d, jobId) {
  const items = [];
  for (const j of d.jobs) if (!jobId || j.id === jobId) for (const u of j.updates || []) items.push({ key: "u" + u.id, title: "", text: u.t, d: u.d, job: j.title });
  for (const a of d.announcements) if (!jobId || a.jobId === jobId) items.push({ key: "a" + a.id, title: a.title, text: a.text, d: day(a.createdAt), job: d.jobs.find((j) => j.id === a.jobId)?.title || "", news: true });
  return items.sort((a, b) => String(b.d).localeCompare(String(a.d)));
}

const FeedList = ({ items }) => <div className="card">{items.map((x) => <div key={x.key} className="line">
  <span>{x.news && <span className="tag Sent" style={{ marginRight: 6 }}>Announcement</span>}{x.title && <b>{x.title} </b>}{x.text}<small style={{ display: "block" }}>{x.job}</small></span><small>{dmy(x.d)}</small>
</div>)}</div>;

async function downloadDoc(doc, inv, got) {
  try {
    const { makeDoc } = await import("../../lib/pdfQuote.js");
    const D = await makeDoc(doc, inv, got);
    await saveFile(new Blob([await D.save()], { type: "application/pdf" }), `${inv ? "Invoice" : "Quotation"} ${doc.no || ""}.pdf`.replace(/[^\w .-]/g, ""));
  } catch { toast("The PDF could not be made. Try again."); }
}

/* ---------- Home ---------- */
function Home() {
  const d = useClient(), navigate = useNavigate(), h = new Date().getHours();
  const pays = d.jobs.filter((j) => j.payments), files = d.jobs.flatMap((j) => j.files || []);
  const bal = pays.reduce((s, j) => s + j.payments.balance, 0), total = pays.reduce((s, j) => s + j.payments.total, 0), got = pays.reduce((s, j) => s + j.payments.received, 0);
  const news = feed(d);
  const alerts = [
    ...pays.filter((j) => j.payments.balance > 0).map((j) => ["Payment", `${j.title} · ${rs(j.payments.balance)} balance`, () => navigate("/client/billing?tab=payments")]),
    ...news.slice(0, 3).map((x) => [x.news ? "News" : "Update", (x.title ? x.title + " · " : "") + x.text, () => navigate("/client/updates")]),
  ];
  const quick = [["Projects", "/client/projects", "projects"], ["Designs", "/client/designs", "designs"], ["Invoices", "/client/billing", "billing"], ["Updates", "/client/updates", "alert"]];
  return <>
    <div className="hello"><div><h2>{h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening"}, {d.name.split(" ")[0]}</h2><small>{d.jobs.length ? "Here is where your project stands." : "Nothing has been shared with you yet."}</small></div></div>
    <div className="quick">{quick.map(([t, p, ic]) => <button key={t} onClick={() => navigate(p)}><Ico n={ic} /><b>+</b>{t}</button>)}</div>
    <div className="tiles">
      <button className="hero" onClick={() => navigate("/client/billing?tab=payments")}>
        <small>Balance due</small><b className="n">{pays.length ? K(bal) : "—"}</b>
        <div className="meter"><i style={{ width: `${total ? (got / total) * 100 : 0}%` }} /></div>
        <small>{pays.length ? `${K(got)} paid of ${K(total)}` : "No invoices available."}</small>
      </button>
      <button className="card tile" onClick={() => navigate("/client/projects")}><small>Projects shared</small><b className="n">{d.jobs.length}</b></button>
      <button className="card tile" onClick={() => navigate("/client/designs")}><small>Designs shared</small><b className="n">{files.length}</b></button>
    </div>
    <H2>Needs attention</H2>
    <div className="card list">{alerts.length ? alerts.map(([k, t, f], n) => <button key={n} onClick={f}><span className="tag Sent">{k}</span><span>{t}</span><span>→</span></button>) : <p className="m">Nothing pending.</p>}</div>
    <H2>Your projects</H2>
    <ProjectCards jobs={d.jobs} />
    <H2>Latest updates</H2>
    {news.length ? <FeedList items={news.slice(0, 5)} /> : <Empty>No updates available.</Empty>}
  </>;
}

function ProjectCards({ jobs }) {
  const navigate = useNavigate();
  if (!jobs.length) return <Empty>No projects shared yet.</Empty>;
  return <div className="cards">{jobs.map((j) => <button key={j.id} className="card job" onClick={() => navigate("/client/projects/" + encodeURIComponent(j.id))}>
    <span className="row" style={{ flexWrap: "nowrap" }}>
      {j.progress != null && <Ring p={j.progress} />}
      <span style={{ flex: 1 }}><JobTitle>{j.title}</JobTitle><small style={{ display: "block" }}>{j.place}{j.stageName ? " · " + j.stageName : ""}</small></span>
    </span>
  </button>)}</div>;
}

/* ---------- Projects ---------- */
const Projects = () => <><div className="row"><H2 style={{ margin: 0 }}>Projects</H2></div><ProjectCards jobs={useClient().jobs} /></>;

const STEPS = ["Approved", "Advance paid", "Mid payment paid", "Handed over"];

/** The same chart the studio makes, drawn from what the server sends. Payment figures are in it only when payments are shared. */
function Chart({ c, title }) {
  const [logo, setLogo] = useState(logoImg.complete && logoImg.naturalWidth > 0), json = JSON.stringify(c);
  useEffect(() => { if (logo) return; const f = () => setLogo(true); logoImg.addEventListener("load", f); return () => logoImg.removeEventListener("load", f); }, [logo]);
  const canvas = useMemo(() => { try { return drawSch(JSON.parse(json)); } catch { return null; } }, [json, logo]);
  const src = useMemo(() => canvas?.toDataURL("image/png"), [canvas]);
  if (!src) return null;
  const save = () => canvas.toBlob((b) => saveFile(b, (title + " work schedule").replace(/[^\w -]/g, "") + ".png").catch(() => toast("Not saved. Try again")), "image/png");
  return <>
    <div className="gantt"><img className="slide" alt={"Work schedule chart for " + title} src={src} onClick={() => showImg(src, "Work schedule chart")} /></div>
    <p className="row"><small>Swipe sideways to see the whole chart, or tap to enlarge.</small><button onClick={save}>Download chart</button></p>
  </>;
}

function Works({ s, title }) {
  return <>{s.chart && s.works.length > 0 && <Chart c={s.chart} title={title} />}<WorkList s={s} /></>;
}
function WorkList({ s }) {
  return <div className="card works">
    <p className="m" style={{ marginTop: 0 }}>{dmy(s.start)} to {dmy(s.end)}</p>
    {s.works.map((w, n) => <div key={n} className="line"><span style={{ flex: 1 }}>{w.name}<div className="work-bar"><i style={{ width: w.done + "%" }} /></div></span><small>{dmy(w.from)} – {dmy(w.to)}</small></div>)}
  </div>;
}
const Tasks = ({ list }) => <div className="card">{list.length ? list.map((t, k) => <label key={k} className="line check"><input type="checkbox" checked={t.done} disabled readOnly aria-label={t.t} /><span className={t.done ? "done" : ""}>{t.t}<small>{t.due ? " · " + dmy(t.due) : ""}</small></span></label>) : <p className="m">No tasks yet.</p>}</div>;

function ProjectDetail() {
  const d = useClient(), navigate = useNavigate(), { id } = useParams();
  const j = d.jobs.find((x) => x.id === id);
  if (!j) return <><button onClick={() => navigate("/client/projects")}>← All projects</button><Empty>This project is not shared with you.</Empty></>;
  const news = feed(d, j.id);
  return <>
    <button onClick={() => navigate("/client/projects")}>← All projects</button>
    <div className="hero banner"><div><small>{j.stageName || "Your project"}</small><b className="n">{j.title}</b><small>{j.place}</small></div>{j.progress != null && <Ring p={j.progress} />}</div>
    {j.stage >= 4 && <div className="card"><span className="steps">{STEPS.map((s, n) => <i key={s} className={n <= j.stage - 4 ? "d" : ""} title={s} />)}</span><small style={{ display: "block", marginTop: 6 }}>{STEPS.map((s, n) => (n <= j.stage - 4 ? "✓ " : "") + s).join("  ·  ")}</small></div>}
    {j.payments && <div className="tiles three">
      <div className="card tile"><small>Value</small><b>{K(j.payments.total)}</b></div>
      <div className="card tile"><small>Paid</small><b>{K(j.payments.received)}</b></div>
      <div className="card tile"><small>Balance</small><b>{K(j.payments.balance)}</b></div>
    </div>}
    {j.schedule && <><H2>Work schedule</H2><Works s={j.schedule} title={j.title} /></>}
    {j.tasks && <><H2>Tasks</H2><Tasks list={j.tasks} /></>}
    {j.files && <><H2>Designs and files</H2>{j.files.length ? <Files files={j.files} /> : <Empty>No designs shared yet.</Empty>}</>}
    {(j.quotations?.length > 0 || j.invoice) && <><H2>Billing</H2><div className="card">
      {(j.quotations || []).map((x) => <div key={x.id} className="line"><span>Quotation {x.doc.no}{x.doc.opt && <> <span className="tag Sent">{x.doc.opt}</span></>}<small style={{ display: "block" }}>{rs(x.totals.t)}</small></span><button onClick={() => navigate("/client/billing?tab=quotations" + (x.doc.opt ? "&opt=" + x.doc.opt : ""))}>Open</button></div>)}
      {j.invoice && <div className="line"><span>Invoice {j.invoice.doc.no}<small style={{ display: "block" }}>{rs(j.invoice.totals.t)}</small></span><button onClick={() => navigate("/client/billing?tab=invoices")}>Open</button></div>}
    </div></>}
    {(j.updates || news.length > 0) && <><H2>Updates</H2>{news.length ? <FeedList items={news} /> : <Empty>No updates available.</Empty>}</>}
    {!j.visible.length && <Empty>The studio will share progress, designs and invoices for this project here.</Empty>}
  </>;
}

/* ---------- Designs ---------- */
function Files({ files }) {
  const imgs = files.filter(isImg), docs = files.filter((f) => !isImg(f));
  return <>
    {imgs.length > 0 && <div className="card"><div className="thumbs">{imgs.map((f) => <figure key={f.id}>
      <a href={fileUrl(f)} target="_blank" rel="noopener"><img src={fileUrl(f)} alt={f.title} loading="lazy" /></a>
      <small style={{ display: "block" }}>{f.title}</small>
    </figure>)}</div></div>}
    {docs.length > 0 && <div className="card">{docs.map((f) => <div key={f.id} className="line file-line">
      <span>{f.title}<small style={{ display: "block" }}>Shared {dmy(day(f.createdAt))} · {(f.size / 1048576).toFixed(1)} MB</small></span>
      <span className="acct"><a className="btn" href={fileUrl(f)} target="_blank" rel="noopener">View</a><a className="btn" href={fileUrl(f) + "?download=1"}>Download</a></span>
    </div>)}</div>}
  </>;
}

function Designs() {
  const d = useClient(), list = d.jobs.filter((j) => j.files?.length);
  return <>
    <div className="row"><H2 style={{ margin: 0 }}>Designs</H2></div>
    {list.length ? list.map((j) => <div key={j.id}><h3>{j.title}</h3><Files files={j.files} /></div>) : <Empty>No designs shared yet.</Empty>}
  </>;
}

/* ---------- Billing ---------- */
const TAG = { received: ["Received", "Approved"], due: ["Due now", "Sent"], later: ["Later", ""] };

function DocCard({ j, x, inv = false }) {
  const [busy, setBusy] = useState(false);
  return <div className="card">
    <div className="line"><span><b>{inv ? "Invoice" : "Quotation"} {x.doc.no}</b><small style={{ display: "block" }}>{x.title || j.title}{x.doc.opt && !inv ? " · " + x.doc.opt : ""} · {dmy(x.doc.date)}{x.doc.expiry ? (inv ? " · due " : " · valid till ") + dmy(x.doc.expiry) : ""}</small></span>
      <button className="p" disabled={busy} onClick={async () => { setBusy(true); await downloadDoc(x.doc, inv, x.received || 0); setBusy(false); }}>{busy ? "Preparing…" : "Download PDF"}</button></div>
    {x.doc.sections.filter((s) => s.items.length).map((s, k) => <div key={k} className="line"><span>{s.name}<small> · {s.items.length} item{s.items.length > 1 ? "s" : ""}</small></span><span>{rs(s.items.reduce((a, i) => a + i.qty * i.rate, 0))}</span></div>)}
    {sumRows(x.doc, x.totals).map(([a, b]) => <div key={a} className="line"><span>{a}</span><span>{b}</span></div>)}
    {inv && <><div className="line"><span>Received</span><strong>{rs(x.received)}</strong></div><div className="line"><span>Balance due</span><strong>{rs(Math.max(0, x.totals.t - x.received))}</strong></div></>}
  </div>;
}

function Payments({ j }) {
  const p = j.payments;
  return <>
    <h3>{j.title}</h3>
    <div className="tiles"><div className="hero"><small>Balance due</small><b className="n">{rs(p.balance)}</b><div className="meter"><i style={{ width: `${p.total ? (p.received / p.total) * 100 : 0}%` }} /></div><small>{rs(p.received)} paid of {rs(p.total)}</small></div></div>
    <div className="card">{p.milestones.map((m) => <div key={m.name} className="line"><span>{m.name} {m.pct}%<small> {rs(m.amount)}{m.got > 0.5 && <><br />{rs(m.got)} received, {rs(m.amount - m.got)} to go</>}</small></span>{TAG[m.status][1] ? <span className={"tag " + TAG[m.status][1]}>{TAG[m.status][0]}</span> : <small>{TAG[m.status][0]}</small>}</div>)}
      {p.bank && <><p className="m" style={{ marginBottom: 2 }}>How to pay</p><p style={{ whiteSpace: "pre-line", marginTop: 0 }}>{p.bank}</p>{p.invoiceNo && <p className="m">Please quote invoice number {p.invoiceNo} with your payment.</p>}</>}
    </div>
  </>;
}

/** Quotations on three pages, High, Mid and Low, as set on each quotation by the studio. Older quotations without an option show on every page. */
function Quotations({ list }) {
  const loc = useLocation(), navigate = useNavigate(), asked = new URLSearchParams(loc.search).get("opt");
  const at = OPTS.includes(asked) ? asked : OPTS.find((o) => list.some(({ x }) => x.doc.opt === o)) || OPTS[0];
  const shown = list.filter(({ x }) => !OPTS.includes(x.doc.opt) || x.doc.opt === at);
  return <>
    <Seg value={at} options={OPTS.map((o) => [o, o])} onChange={(o) => navigate("/client/billing?tab=quotations&opt=" + o, { replace: true })} />
    {shown.length ? shown.map(({ j, x }) => <DocCard key={j.id + x.id} j={j} x={x} />) : <Empty>No {at} quotation shared yet.</Empty>}
  </>;
}

function Billing() {
  const d = useClient(), loc = useLocation(), navigate = useNavigate();
  const tab = new URLSearchParams(loc.search).get("tab") || "invoices";
  const inv = d.jobs.filter((j) => j.invoice), quo = d.jobs.flatMap((j) => (j.quotations || []).map((x) => ({ j, x }))), pay = d.jobs.filter((j) => j.payments);
  return <>
    <div className="row"><H2 style={{ margin: 0 }}>Billing</H2></div>
    <Seg value={tab} options={[["invoices", "Invoices"], ["quotations", "Quotations"], ["payments", "Payments"]]} onChange={(v) => navigate("/client/billing?tab=" + v, { replace: true })} />
    {tab == "invoices" ? (inv.length ? inv.map((j) => <DocCard key={j.id} j={j} x={j.invoice} inv />) : <Empty>No invoices available.</Empty>)
      : tab == "quotations" ? <Quotations list={quo} />
      : (pay.length ? pay.map((j) => <Payments key={j.id} j={j} />) : <Empty>No payment information shared yet.</Empty>)}
  </>;
}

/* ---------- Updates ---------- */
function Updates() {
  const items = feed(useClient());
  return <><div className="row"><H2 style={{ margin: 0 }}>Updates</H2></div>{items.length ? <FeedList items={items} /> : <Empty>No updates available.</Empty>}</>;
}

/* ---------- Schedule ---------- */
function Schedule() {
  const d = useClient(), list = d.jobs.filter((j) => j.schedule || j.tasks);
  return <>
    <div className="row"><H2 style={{ margin: 0 }}>Schedule</H2></div>
    {list.length ? list.map((j) => <div key={j.id}>
      <h3>{j.title}</h3>
      {j.schedule && <Works s={j.schedule} title={j.title} />}
      {j.tasks && <Tasks list={j.tasks} />}
    </div>) : <Empty>No schedules or tasks shared yet.</Empty>}
  </>;
}

/* ---------- Profile: what the studio keeps about this client (People › Clients), read-only here ---------- */
const PROFILE_ROWS = [["contact", "Contact person"], ["phone", "Phone"], ["email", "Email"], ["address", "Address"], ["city", "City"], ["gstin", "GSTIN"], ["website", "Website"], ["instagram", "Instagram"]];
function Profile() {
  const d = useClient(), p = d.profile;
  return <>
    <div className="row"><H2 style={{ margin: 0 }}>Profile</H2></div>
    <div className="card profile-card">
      <div className="row" style={{ justifyContent: "flex-start", gap: 16, flexWrap: "nowrap" }}>
        {p?.logo ? <img className="cl-logo" src={p.logo} alt={p.name + " logo"} width="72" height="72" /> : <span className="av" style={{ width: 72, height: 72, fontSize: 28 }}>{(p?.name || d.name || "?")[0]}</span>}
        <span><b style={{ fontSize: 20 }}>{p?.name || d.name}</b><small style={{ display: "block" }}>Signed in as {d.email}</small></span>
      </div>
      {p ? PROFILE_ROWS.filter(([k]) => p[k]).map(([k, l]) => <div key={k} className="line"><small>{l}</small><span style={{ textAlign: "right" }}>{k === "website" ? <a href={/^https?:/.test(p[k]) ? p[k] : "https://" + p[k]} target="_blank" rel="noreferrer">{p[k]}</a> : p[k]}</span></div>)
        : <p className="m">The studio has not set up your profile yet.</p>}
      <div className="line cp-look"><small>Light or dark look</small><ThemeButton /></div>
      <div className="line"><small>Projects</small><span>{d.jobs.length ? d.jobs.map((j) => j.title).join(", ") : "None shared yet"}</span></div>
    </div>
    <p className="m">To change these details, contact the L-Space team.</p>
  </>;
}

/* ---------- frame (same markup and classes as the studio Layout) ---------- */
const NAV = [["Home", "/client/dashboard", "home"], ["Projects", "/client/projects", "projects"], ["Designs", "/client/designs", "designs"], ["Billing", "/client/billing", "billing"], ["Updates", "/client/updates", "alert"], ["Schedule", "/client/schedule", "schedule"], ["Profile", "/client/profile", "people"]];

export default function ClientApp() {
  useTheme("client");
  const d = useClient(), navigate = useNavigate(), { pathname } = useLocation();
  useEffect(() => {
    document.title = "LSPACE Studio";
    load();
    const t = setInterval(load, 20000);
    addEventListener("focus", load);
    return () => { clearInterval(t); removeEventListener("focus", load); };
  }, []);
  useEffect(() => { scrollTo(0, 0); }, [pathname]);
  const at = (NAV.slice(1).find(([, p]) => pathname.startsWith(p)) || NAV[0])[0];
  return <>
    <aside className="ov-side" aria-label="Client portal">
      <div className="ov-brand"><img src={logoUrl} alt="" width="40" height="40" /><div><b>LSPACE Studio</b><small>Client dashboard</small></div></div>
      <div role="navigation" aria-label="Sections" className="ov-links">
        {NAV.map(([t, p, ic]) => <button key={t} className={"ov-link" + (t == at ? " on" : "")} aria-current={t == at ? "page" : undefined} onClick={() => navigate(p)}><Ico n={ic} />{t}</button>)}
      </div>
      <AccountCard />
    </aside>
    <main className="ov-main">
      <header className="ov-head">
        <img className="ov-logo-m" src={logoUrl} alt="L-Space" width="48" height="48" />
        <div className="ov-title"><h1>LSPACE Studio</h1><small>Client dashboard</small></div>
        <div className="ov-tools"><span className="ov-theme"><ThemeButton /></span><span className="cp-acc"><Account /></span></div>
      </header>
      <div id="view" className="enter" key={pathname}>
        {!d ? (err ? <div className="card"><p>{err}</p><button className="p" onClick={load}>Try again</button></div> : <p className="m pulse" role="status">Loading…</p>) :
          <Routes>
            <Route path="dashboard" element={<Home />} />
            <Route path="projects" element={<Projects />} />
            <Route path="projects/:id" element={<ProjectDetail />} />
            <Route path="designs" element={<Designs />} />
            <Route path="billing" element={<Billing />} />
            <Route path="updates" element={<Updates />} />
            <Route path="schedule" element={<Schedule />} />
            <Route path="profile" element={<Profile />} />
            <Route path="*" element={<Navigate to="/client/dashboard" replace />} />
          </Routes>}
      </div>
    </main>
    <nav id="nav">{NAV.map(([t, p, ic]) => <button key={t} className={t == at ? "on" : ""} onClick={() => navigate(p)}><b aria-hidden="true"><Ico n={ic} /></b>{t}</button>)}</nav>
    <Sheet />
    <Toast />
  </>;
}
