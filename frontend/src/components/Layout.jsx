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
import { useTheme, ThemeButton } from "../lib/theme.jsx";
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
  useTheme("studio");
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
