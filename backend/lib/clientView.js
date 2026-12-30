// Everything one client account may see, and nothing else. Used for the client's own request and for the
// owner's "View as client", so both always show the same thing.
// Each block needs three things: the project is shared with this client, its switch is on, and a copy was shared.
import { getState, clientProfile } from "./studio.js";
import { copiesOf, invKind, quotationView, invoiceView, scheduleView } from "./copies.js";

const fileInfo = (s) => ({ id: s.id, title: s.title, mime: s.mime || "application/pdf", size: s.size, createdAt: s.createdAt });

export function clientView(u, shares, announcements, docsFor = () => [], photosFor = () => [], meetingsFor = () => []) {
  const ids = new Set(u.jobIds || []);
  const jobs = (getState().data?.jobs || []).filter((j) => ids.has(j.id)).map((j) => {
    const on = (u.share && u.share[j.id]) || {}, c = copiesOf(j.id);
    const out = { id: j.id, title: c.title || j.title || j.q?.title || j.place || "Your project", place: c.place ?? (j.place || "") };
    const bill = (k) => (c[k] && (on.invoice || on.payments) ? invoiceView(c[k], !!on.invoice) : null);
    const first = c[invKind(j.inv)] ? invKind(j.inv) : "invoice", inv = bill(first); // the schedule's amounts follow the project's first invoice
    if (on.quotation && c.quotation) out.quotation = quotationView(c.quotation);
    if (on.quotation) out.more = Object.keys(c).filter((k) => k.startsWith("quotation:")).map((k) => ({ key: k, ...quotationView(c[k]) }));
    if (inv) out.invoice = inv;
    const others = Object.keys(c).filter((k) => k !== first && k.split(":")[0] === "invoice").map((k) => ({ key: k, ...bill(k) })).filter((v) => v.no != null || v.total != null);
    if (others.length) out.moreInv = others;
    if (c.schedule && on.schedule) out.schedule = scheduleView(c.schedule, inv);
    else if (c.schedule && on.progress) out.progress = scheduleView(c.schedule).progress;
    if (on.updates) out.updates = (j.log || []).filter((l) => l.client).map((l) => ({ id: l.id, t: l.t, d: l.d })); // each one was marked "Client sees" by the owner
    if (on.photos) out.photos = photosFor(j.id); // each one was shared by an admin on Daily work
    if (on.meetings) out.meetings = meetingsFor(j.id); // minutes an admin chose to show, with everyone's comments
    out.files = [...(on.designs ? shares.filter((s) => s.jobId === j.id).map(fileInfo) : []), ...docsFor(j.id)];
    return out;
  });
  const updatesOn = new Set(jobs.filter((j) => j.updates).map((j) => j.id));
  const news = announcements
    .filter((a) => !a.jobId || updatesOn.has(a.jobId)) // a project's announcements follow its "Updates" switch
    .map((a) => ({ id: a.id, jobId: a.jobId, title: a.title, text: a.text, createdAt: a.createdAt }));
  return { name: u.name, email: u.email, profile: clientProfile(u), jobs, announcements: news };
}
