// "View as client": the owner sees exactly what the client's app shows for one project. Read-only.
import { useEffect, useState } from "react";
import { useParams, useNavigate, useLocation } from "react-router-dom";
import { request } from "../../lib/auth.js";
import { db } from "../../store/db.js";
import { saveNow } from "../../store/sync.js";
import { useTheme } from "../../lib/theme.jsx";
import { ClientScreens } from "./ClientScreens.jsx";
import "../../styles/kit.css";

export default function ViewAsClient() {
  const { job } = useParams(), navigate = useNavigate(), [d, setD] = useState(null), [err, setErr] = useState("");
  const [from] = useState(useLocation().state?.from); // where it was opened; moving between the client's pages does not change it
  useTheme("client");
  const base = "/api/admin/client-view/" + encodeURIComponent(job), at = db.jobs.findIndex((j) => j.id === job);
  useEffect(() => { saveNow().catch(() => {}).then(() => request("GET", base)).then(setD, (e) => setErr(e.message)); }, [base]);
  const back = () => navigate(from || (at < 0 ? "/projects" : "/projects/" + at));
  return <>
    <div className="cl-ban"><span>You are viewing as the client{d && !d.login ? ". No client login can open this yet" : ""}</span><button onClick={back}>Back to studio</button></div>
    {err ? <div id="cl"><div className="card"><p>{err}</p></div></div> : !d ? <div id="cl"><p className="m pulse" role="status">Loading…</p></div>
      : <ClientScreens d={d} start={job} root={"/view-as-client/" + encodeURIComponent(job)} fileUrl={(f) => `${base}/files/${encodeURIComponent(f.id)}`} preview />}
  </>;
}
