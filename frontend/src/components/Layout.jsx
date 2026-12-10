// Page frame: header, the current screen, the floating dock, sheet and toast.
import { useEffect } from "react";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { setNavigator } from "../lib/nav.js";
import { logoUrl } from "../lib/fx.js";
import { useStore } from "../store/db.js";
import { Sheet } from "./Sheet.jsx";
import { Ico } from "./ui.jsx";
import { Account } from "./Account.jsx";
import { Toast } from "./Toast.jsx";

const NAV = [["Home", "/"], ["Leads", "/leads"], ["Projects", "/projects"], ["Designs", "/designs"], ["Schedule", "/schedule"], ["Billing", "/quotations"], ["Money", "/money"], ["People", "/people"]];
const activeTab = (path) => {
  if (path.startsWith("/quotations") || path.startsWith("/invoices")) return "Billing";
  const hit = NAV.find(([, p]) => p != "/" && path.startsWith(p));
  return hit ? hit[0] : "Home";
};

export default function Layout() {
  useStore();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  useEffect(() => { setNavigator(navigate); }, [navigate]);
  useEffect(() => { scrollTo(0, 0); }, [pathname]);
  const at = activeTab(pathname);
  return <>
    <main>
      <header><img src={logoUrl} alt="L-Space" width="52" height="52" /><div><h1>L-Space Studio</h1><small>Prototype with sample clients and rates</small></div><Account /></header>
      <div id="view" className="enter" key={pathname}><Outlet /></div>
    </main>
    <nav id="nav">
      {NAV.map(([t, p]) => <button key={t} className={t == at ? "on" : ""} onClick={() => navigate(p)}><b aria-hidden="true"><Ico n={t.toLowerCase()} /></b>{t}</button>)}
    </nav>
    <Sheet />
    <Toast />
  </>;
}
