// A client's heading with their projects under it. Used on every list that is grouped by client.
import { Logo } from "../pages/Clients.jsx";
import { K } from "../lib/core.js";
import { go } from "../lib/nav.js";
import { Ico } from "./ui.jsx";

/** Back to Projects, on the lists that cover every project. */
export const ToProjects = () => <button className="pj-back" onClick={() => go("/projects")}><Ico n="back" />All projects</button>;

export function ClientGroup({ g, note, children }) {
  return <section className="cgroup" aria-label={g.name}>
    <div className="cgroup-h"><Logo c={g.client || { name: g.name }} size={32} /><h3>{g.name}</h3>{note != null && <small>{note}</small>}</div>
    {children}
  </section>;
}
export const projectsNote = (n) => `${n} project${n == 1 ? "" : "s"}`;
export const dueNote = (v) => (v > 0 ? K(v) + " due" : "Nothing due");

/** A project that has nothing on this page yet, with the button that starts it. */
export const NotStarted = ({ title, sub, action, onClick }) => <div className="card row notstarted">
  <span><strong>{title}</strong><small style={{ display: "block" }}>{sub}</small></span><button type="button" onClick={onClick}>{action}</button>
</div>;
