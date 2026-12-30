// Client portal. Everything comes from GET /api/client/overview, which the server builds only from the fixed copies,
// files and updates the studio shared with this account. The one thing a client can send is a comment on minutes.
import { useEffect, useSyncExternalStore } from "react";
import { request } from "../../lib/auth.js";
import { Sheet } from "../../components/Sheet.jsx";
import { Toast } from "../../components/Toast.jsx";
import { useTheme } from "../../lib/theme.jsx";
import { ClientScreens } from "./ClientScreens.jsx";
import "../../styles/kit.css";

/* refreshed every 20 s and on focus, so sharing changes appear on every device */
let data = null, err = "";
const subs = new Set();
const emit = () => subs.forEach((f) => f());
async function load() {
  try { data = await request("GET", "/api/client/overview"); err = ""; }
  catch (e) { if (e.status !== 401) err = e.message; }
  emit();
}
async function comment(id, text, to) { await request("POST", `/api/client/meetings/${encodeURIComponent(id)}/comments`, { text, to }); await load(); }
const fileUrl = (f) => "/api/client/files/" + encodeURIComponent(f.id);

export default function ClientApp() {
  const d = useSyncExternalStore((cb) => { subs.add(cb); return () => subs.delete(cb); }, () => data || err);
  useTheme("client");
  useEffect(() => {
    document.title = "LSPACE";
    load();
    const t = setInterval(load, 20000);
    addEventListener("focus", load);
    return () => { clearInterval(t); removeEventListener("focus", load); };
  }, []);
  return <>
    {!data ? <div id="cl">{d ? <div className="card" style={{ marginTop: 40 }}><p>{err}</p><button className="p" onClick={load}>Try again</button></div> : <p className="m pulse" role="status" style={{ marginTop: 80, textAlign: "center" }}>Loading…</p>}</div>
      : <ClientScreens d={data} root="/client" home="/client/dashboard" fileUrl={fileUrl} onComment={comment} />}
    <Sheet />
    <Toast />
  </>;
}
