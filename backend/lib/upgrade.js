// Older projects kept further quotations in j.alts, each with its option (opt) and "shown to the client" mark.
// They now live in j.more, each with its own status. Nothing is dropped: every quotation keeps its id, number and items.
// Same code in frontend/src/lib/upgrade.js. Change both together.
const TIERS = ["High", "Mid", "Low"];
const tierOf = (q) => { if (q && !q.tier && TIERS.includes(q.opt)) q.tier = q.opt; };

export function upgradeJob(j) {
  if (!j || typeof j !== "object") return j;
  if (j.q && typeof j.q === "object") {
    tierOf(j.q);
    if (j.stage >= 4 && j.q.opt && !j.q.okTier) j.q.okTier = j.q.tier || "High";
  }
  if (Array.isArray(j.alts)) {
    const more = Array.isArray(j.more) ? j.more : [], have = new Set(more.map((q) => q && q.id));
    j.alts.forEach((q, k) => {
      if (!q || typeof q !== "object") return;
      let id = /^[\w-]{1,40}$/.test(q.id || "") ? q.id : "a" + k;
      if (have.has(id)) { if (q.id === id) return; while (have.has(id)) id += "x"; }
      have.add(id); tierOf(q);
      more.push({ ...q, id, st: q.st || (q.shown === false || (q.shown == null && !(j.stage >= 3)) ? "Draft" : "Sent") });
    });
    if (more.length) j.more = more;
    delete j.alts;
  }
  return j;
}
export function upgradeDoc(d) { if (d && Array.isArray(d.jobs)) d.jobs.forEach(upgradeJob); return d; }
