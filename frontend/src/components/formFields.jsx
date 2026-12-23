// Named fields for sheet forms (the original inp() and opt()). Values are read with FormData on submit.
import { DateIn } from "./ui.jsx";
import { useLogins } from "../lib/logins.js";
import { short } from "../lib/core.js";

export function Inp({ n, l, t = "text", required = true, def, ...p }) {
  if (t == "date") return <label>{l}<DateIn name={n} value={def} required={required} /></label>;
  return <label>{l}<input name={n} type={t} required={required} defaultValue={def} {...p} /></label>;
}
export function Opt({ n, l, list, val }) {
  return <label>{l}<select name={n} defaultValue={val == null ? undefined : String(val)}>{list.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>;
}
/** Who a task goes to: the team list, plus every admin login that is not on it under the same name. */
export function Assignee({ team }) {
  const { users } = useLogins(), key = (s) => short(s).trim().toLowerCase();
  const has = new Set(team.map((p) => key(p.n)));
  const admins = (users || []).filter((u) => u.role === "admin" && u.active !== false && !has.has(key(u.name)));
  return <Opt n="who" l="Assign to" list={[...team.map((p) => [p.n, short(p.n)]), ...admins.map((u) => [u.name, u.name + " (admin)"])]} />;
}
