// Page frame: sidebar (wide screens), header, the current screen, the bottom bar (phones), sheet and toast.
import { useCallback, useEffect, useRef, useState } from "react";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { setNavigator } from "../lib/nav.js";
import { logoUrl } from "../lib/fx.js";
import { ui, useStore, refresh } from "../store/db.js";
import { live } from "../lib/core.js";
import { Sheet } from "./Sheet.jsx";
import { Ico } from "./ui.jsx";
import { Account, openPassword } from "./Account.jsx";
import { useAuth, signOut } from "../lib/auth.js";
import { Toast } from "./Toast.jsx";
import { InstallButton } from "./InstallButton.jsx";
import { UndoBar } from "./UndoBar.jsx";
import { useTheme, ThemeButton, useDark, flipTheme } from "../lib/theme.jsx";
import { useReminders, watchReminders, pushRenew, dueAt } from "../lib/reminders.js";
import "../styles/overview.css";
import "../styles/kit.css";
import "../styles/meetings.css";

// Menu: [label, path, icon]. Vendors, Logins and Sharing are tabs beside the team.
// Designs, schedules and billing are opened inside a project; the lists across all projects are linked at the foot of Projects.
const NAV = [["Overview", "/", "home"], ["Business", "/money", "business"], ["Leads", "/leads", "leads"], ["Clients", "/clients", "clients"], ["Projects", "/projects", "projects"], ["To do List", "/todo", "task"], ["Daily work", "/daily", "camera"], ["Team", "/people", "people"]];
// Phones: these stay in the bottom bar, the rest is in the Menu.
const DOCK = ["Overview", "Leads", "Clients", "Projects"];
const activeTab = (path) => {
  if (/^\/(designs|schedule|quotations|invoices|payments)(\/|$)/.test(path)) return "Projects";
  const hit = NAV.find(([, p]) => p != "/" && path.startsWith(p));
  return hit ? hit[0] : "Overview";
};

const Sun = <><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></>;
const Moon = <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" />;
const Svg = ({ children }) => <svg viewBox="0 0 24 24" aria-hidden="true">{children}</svg>;

function useClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 30e3); return () => clearInterval(t); }, []);
  return now;
}

/** The menu itself, the same in the sidebar (wide screens) and the slide-in drawer (phones). onClose: drawer only. */
function MenuBody({ at, onGo, onClose }) {
  const { user } = useAuth(), { items } = useReminders();
  const late = (items || []).filter((r) => !r.done && dueAt(r) <= Date.now()).length;
  const dark = useDark();
  const link = ([t, p, ic]) => <button key={t} className={"mn-link" + (t == at ? " on" : "")} aria-current={t == at ? "page" : undefined} onClick={() => onGo(p)}><Ico n={ic} />{t}{p == "/todo" && late > 0 && <span className="mn-n" aria-label={late + " due"}>{late}</span>}</button>;
  return <>
    <div className="mn-brand">
      <img src={logoUrl} alt="" width="48" height="48" />
      <div><b>LSPACE Studio</b><small>Interiors &amp; construction</small></div>
      {onClose && <button className="mn-sq" onClick={onClose} aria-label="Close menu"><Svg><path d="M6 6l12 12M18 6L6 18" /></Svg></button>}
    </div>
    <div role="navigation" aria-label="Sections" className="mn-links">{NAV.map(link)}</div>
    <div className="mn-foot">
      <InstallButton onBefore={onClose} />
      <div className="mn-pair">
        <button onClick={flipTheme} aria-label={dark ? "Dark theme on. Switch to light" : "Light theme on. Switch to dark"}><Svg>{dark ? Moon : Sun}</Svg>{dark ? "Dark" : "Light"}</button>
        {user && <button onClick={() => { onClose?.(); openPassword(); }}><Svg><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></Svg>Password</button>}
      </div>
      {user && <div className="mn-acct">
        <span className="mn-av" aria-hidden="true">{(user.name || "?").trim().charAt(0).toUpperCase()}</span>
        <div><b>{user.name}</b><small>{user.email}</small></div>
        <button className="mn-sq" onClick={signOut} aria-label="Sign out" title="Sign out"><Svg><path d="M10 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4M9.5 12H20M16 8l4 4-4 4" /></Svg></button>
      </div>}
    </div>
  </>;
}

/** Phones: the menu slides in from the left over the page. Closes with the ✕, a tap outside or Escape. */
function PhoneMenu({ at, onGo, onClose }) {
  const panel = useRef(null);
  useEffect(() => {
    const opener = document.activeElement;
    const key = (e) => {
      if (e.key == "Escape") onClose();
      if (e.key != "Tab") return;
      const b = [...panel.current.querySelectorAll("button")], first = b[0], last = b[b.length - 1];
      if (e.shiftKey && document.activeElement == first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement == last) { e.preventDefault(); first.focus(); }
    };
    addEventListener("keydown", key); panel.current?.querySelector("button")?.focus();
    document.documentElement.classList.add("menu-open");
    return () => { removeEventListener("keydown", key); document.documentElement.classList.remove("menu-open"); opener?.focus?.(); };
  }, [onClose]);
  return <div className="pm" role="dialog" aria-modal="true" aria-label="Menu" onClick={(e) => e.target == e.currentTarget && onClose()}>
    <div className="mn pm-panel" ref={panel}><MenuBody at={at} onGo={onGo} onClose={onClose} /></div>
  </div>;
}

export default function Layout() {
  useTheme("studio");
  const { jobs } = useStore();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const now = useClock();
  useEffect(() => { setNavigator(navigate); }, [navigate]);
  useEffect(() => { scrollTo(0, 0); }, [pathname]);
  useEffect(() => { pushRenew(); return watchReminders(); }, []);
  const at = activeTab(pathname);
  const [menu, setMenu] = useState(false);
  const closeMenu = useCallback(() => setMenu(false), []);
  useEffect(() => { setMenu(false); }, [pathname]);
  const goTo = useCallback((p) => { setMenu(false); if (p == "/people") { ui.seg.people = "team"; refresh(); } navigate(p); scrollTo(0, 0); }, [navigate]);
  const sites = jobs.filter(live).length;
  return <>
    <aside className="mn ov-side" aria-label="Studio"><MenuBody at={at} onGo={goTo} /></aside>
    <main className="ov-main">
      <header className="ov-head">
        <img className="ov-logo-m" src={logoUrl} alt="L-Space" width="48" height="48" />
        <div className="ov-title"><h1>{at}</h1><small>{now.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" })}</small></div>
        <div className="ov-tools">
          <span className="ov-status"><i aria-hidden="true" />{sites} {sites == 1 ? "site" : "sites"} live<small>{now.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}</small></span>
          <span className="ov-theme"><ThemeButton /></span>
          <span className="ov-acc-m"><Account /></span>
        </div>
      </header>
      <div id="view" className="enter" key={pathname}><Outlet /></div>
    </main>
    <nav id="nav" aria-label="Sections">
      {NAV.filter(([t]) => DOCK.includes(t)).map(([t, p, ic]) => <button key={t} className={t == at ? "on" : ""} aria-current={t == at ? "page" : undefined} onClick={() => navigate(p)}><b aria-hidden="true"><Ico n={ic} /></b>{t == "Overview" ? "Home" : t}</button>)}
      <button className={DOCK.includes(at) ? "" : "on"} aria-haspopup="dialog" aria-expanded={menu} onClick={() => setMenu(true)}><b aria-hidden="true"><Ico n="menu" /></b>Menu</button>
    </nav>
    {menu && <PhoneMenu at={at} onGo={goTo} onClose={closeMenu} />}
    <Sheet />
    <Toast />
    <UndoBar />
  </>;
}
