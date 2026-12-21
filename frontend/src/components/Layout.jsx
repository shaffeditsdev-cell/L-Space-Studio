// Page frame: sidebar (wide screens), header, the current screen, the floating dock (phones), sheet and toast.
import { useCallback, useEffect, useRef, useState } from "react";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { setNavigator } from "../lib/nav.js";
import { logoUrl } from "../lib/fx.js";
import { useStore } from "../store/db.js";
import { live } from "../lib/core.js";
import { Sheet } from "./Sheet.jsx";
import { Ico } from "./ui.jsx";
import { Account, AccountCard, openPassword } from "./Account.jsx";
import { useAuth, signOut } from "../lib/auth.js";
import { Toast } from "./Toast.jsx";
import { InstallButton } from "./InstallButton.jsx";
import { UndoBar } from "./UndoBar.jsx";
import "../styles/overview.css";

// [label, path, icon]
const NAV = [["Overview", "/", "home"], ["Leads", "/leads", "leads"], ["Projects", "/projects", "projects"], ["Designs", "/designs", "designs"], ["Schedule", "/schedule", "schedule"], ["Billing", "/quotations", "billing"], ["Money", "/money", "money"], ["People", "/people", "people"]];
// Phones and small tablets: these stay in the bottom bar, every page is in the Menu.
const DOCK = ["Overview", "Leads", "Projects", "Billing"];
const activeTab = (path) => {
  if (path.startsWith("/quotations") || path.startsWith("/invoices") || path.startsWith("/payments")) return "Billing";
  const hit = NAV.find(([, p]) => p != "/" && path.startsWith(p));
  return hit ? hit[0] : "Overview";
};

/* ---------- light / dark theme (the CSS already has both; this adds a switch, remembered on this device) ---------- */
const THEME_KEY = "ls-theme";
const systemDark = () => matchMedia("(prefers-color-scheme: dark)").matches;
// data-theme: the user's choice (the original CSS reads it). data-mode: the theme in effect, light or dark,
// so overview.css can lay the palette out without repeating each rule for "chosen" and "system" dark.
const applyTheme = (t) => {
  const root = document.documentElement;
  if (t) root.dataset.theme = t; else delete root.dataset.theme;
  root.dataset.mode = t || (systemDark() ? "dark" : "light");
};
applyTheme(localStorage.getItem(THEME_KEY));
matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => applyTheme(localStorage.getItem(THEME_KEY)));

function ThemeButton() {
  const [dark, setDark] = useState(() => document.documentElement.dataset.mode == "dark");
  const flip = () => { const t = dark ? "light" : "dark"; localStorage.setItem(THEME_KEY, t); applyTheme(t); setDark(!dark); };
  return <button className="ov-icon" onClick={flip} aria-label={dark ? "Switch to light theme" : "Switch to dark theme"} title={dark ? "Light theme" : "Dark theme"}>
    <svg viewBox="0 0 24 24" aria-hidden="true">{dark
      ? <><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></>
      : <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" />}</svg>
  </button>;
}

function useClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 30e3); return () => clearInterval(t); }, []);
  return now;
}

/** Full menu for phones and small tablets: every page, theme, password and sign out. */
function PhoneMenu({ at, onGo, onClose }) {
  const { user } = useAuth();
  const panel = useRef(null);
  useEffect(() => {
    const key = (e) => { if (e.key == "Escape") onClose(); };
    addEventListener("keydown", key); panel.current?.querySelector("button")?.focus();
    document.documentElement.classList.add("menu-open");
    return () => { removeEventListener("keydown", key); document.documentElement.classList.remove("menu-open"); };
  }, [onClose]);
  return <div className="pm" role="dialog" aria-modal="true" aria-label="Menu" onClick={(e) => e.target == e.currentTarget && onClose()}>
    <div className="pm-panel" ref={panel}>
      <div className="pm-top">
        <div className="ov-brand"><img src={logoUrl} alt="" width="40" height="40" /><div><b>LSPACE Studio</b><small>Interiors &amp; construction</small></div></div>
        <button className="pm-x" onClick={onClose} aria-label="Close menu"><Ico n="close" /></button>
      </div>
      <div className="pm-grid">
        {NAV.map(([t, p, ic]) => <button key={t} className={"pm-link" + (t == at ? " on" : "")} aria-current={t == at ? "page" : undefined} onClick={() => onGo(p)}><Ico n={ic} />{t}</button>)}
      </div>
      <InstallButton className="inst-menu" onBefore={onClose} />
      {user && <div className="pm-me">
        <span className="ov-av" aria-hidden="true">{(user.name || "?").trim().charAt(0).toUpperCase()}</span>
        <span className="ov-me-t"><b>{user.name}</b><small>{user.email}</small></span>
        <span className="pm-acts"><ThemeButton /><button onClick={() => { onClose(); openPassword(); }}>Password</button><button onClick={signOut}>Sign out</button></span>
      </div>}
    </div>
  </div>;
}

export default function Layout() {
  const { jobs } = useStore();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const now = useClock();
  useEffect(() => { setNavigator(navigate); }, [navigate]);
  useEffect(() => { scrollTo(0, 0); }, [pathname]);
  const at = activeTab(pathname);
  const [menu, setMenu] = useState(false);
  const closeMenu = useCallback(() => setMenu(false), []);
  useEffect(() => { setMenu(false); }, [pathname]);
  const sites = jobs.filter(live).length;
  return <>
    <aside className="ov-side" aria-label="Studio">
      <div className="ov-brand"><img src={logoUrl} alt="" width="40" height="40" /><div><b>LSPACE Studio</b><small>Interiors &amp; construction</small></div></div>
      <div role="navigation" aria-label="Sections" className="ov-links">
        {NAV.map(([t, p, ic]) => <button key={t} className={"ov-link" + (t == at ? " on" : "")} aria-current={t == at ? "page" : undefined} onClick={() => navigate(p)}><Ico n={ic} />{t}</button>)}
      </div>
      <InstallButton className="inst-side" />
      <AccountCard />
    </aside>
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
      <button className={DOCK.includes(at) ? "" : "on"} aria-haspopup="dialog" aria-expanded={menu} onClick={() => setMenu(true)}><b aria-hidden="true"><Ico n="menu" /></b>{DOCK.includes(at) ? "Menu" : at}</button>
    </nav>
    {menu && <PhoneMenu at={at} onGo={(p) => { setMenu(false); navigate(p); }} onClose={closeMenu} />}
    <Sheet />
    <Toast />
    <UndoBar />
  </>;
}
