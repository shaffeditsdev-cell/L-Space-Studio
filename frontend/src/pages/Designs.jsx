import { useEffect, useState } from "react";
import { useParams, Navigate } from "react-router-dom";
import { db, useStore, commit, refresh } from "../store/db.js";
import { saveNow } from "../store/sync.js";
import { request } from "../lib/auth.js";
import { short, dmy, isProject, titleOf } from "../lib/core.js";
import { byClient } from "../lib/clients.js";
import { ClientGroup, NotStarted, ToProjects } from "../components/ClientGroup.jsx";
import { go } from "../lib/nav.js";
import { toast, party, saveFile, toJpeg, pdfToJpegs } from "../lib/fx.js";
import { H2, H3, In, Area } from "../components/ui.jsx";
import { IMG, putImg, allFiles, listOf, loadImgs, imgSrc, sendImg, uploadMissing } from "../lib/images.js";
import { buildDeck } from "../lib/pdfDeck.js";
import { openViewer } from "../components/Viewer.jsx";
import { newDeck, later, removeAt } from "../store/actions.jsx";
import { confirmDelete, DeleteButton } from "../components/Sheet.jsx";
import { Docs, ShareNote } from "../components/Docs.jsx";

const ROOMS = ["Living room", "Dining", "Kitchen", "Master bedroom", "Bedroom", "Kids' room", "Office cabin", "Reception", "Shop floor", "Pooja room", "Bathroom"];
const KINDS = [["views", "3D concept views", "JPG, PNG or PDF"], ["plans", "2D drawings and elevations", "Layouts and dimensioned views"], ["finishes", "Finishes and materials", "One swatch per photo"]];
const room = (name) => ({ name, note: "", scope: "", views: [], plans: [], finishes: [] });

const deckName = (d) => (d.client + " " + d.title).replace(/[^\w -]/g, "") + ".pdf";
/** The whole presentation, laid out as the client gets it. */
export const previewDeck = (d) => { if (!allFiles(d).length) { toast("Add at least one 3D view or drawing first"); return; } openViewer({ title: d.title || "Design presentation", name: deckName(d), load: () => buildDeck(d) }); };
const showPic = (f) => openViewer({ title: f.name || "Picture", name: (f.name || "Picture") + ".jpg", load: () => IMG.get(f.id)?.blob || f.url });

export function DeckList() {
  const { decks, jobs } = useStore();
  // One entry per project (with all its presentations), then presentations whose project was removed.
  const of = jobs.map((j, i) => ({ j, i, l: decks.map((d, n) => ({ d, i: n })).filter((x) => +x.d.job === i).reverse() })).filter((x) => x.l.length || isProject(x.j));
  const rest = decks.map((d, n) => ({ d, i: n })).filter((x) => !jobs[x.d.job]).reverse();
  const open = (i) => go("/designs/" + i);
  const [, redraw] = useState(0);
  // Pictures kept only on this device (added before they were saved online) also show on the cards.
  useEffect(() => { let on = true; (async () => { for (const d of db.decks) if (allFiles(d).some((f) => !imgSrc(f)) && await loadImgs(d) && on) redraw((n) => n + 1); })(); return () => { on = false; }; }, []);
  const card = ({ d, i }) => { const f = [...d.rooms.flatMap((r) => [...r.views, ...r.plans]), ...d.floor].find((x) => imgSrc(x)); return <div key={d.id || i} className="card dk"><button className="dk-open" onClick={() => open(i)}>
    {f ? <img className="dk-pic" src={imgSrc(f)} alt="" loading="lazy" /> : <span className="dk-pic dk-none">No pictures yet</span>}<span className="dk-tx"><strong>{d.title}</strong><small style={{ display: "block" }}>{jobs[d.job] && titleOf(jobs[d.job]) !== d.place ? titleOf(jobs[d.job]) + " · " : ""}{d.place || d.client}</small><small style={{ display: "block" }}>{d.rooms.length} rooms · {allFiles(d).length} images</small></span></button>
    <div className="dk-do"><button className="p" disabled={!allFiles(d).length} onClick={() => previewDeck(d)}>Preview</button><button onClick={() => open(i)}>Edit</button></div></div>; };
  return <>
    <ToProjects />
    <div className="row"><H2 style={{ margin: 0 }}>Designs</H2><button className="p" onClick={newDeck}>+ New presentation</button></div>
    <p className="m">Upload 3D views and 2D drawings. The presentation PDF is laid out for you.</p>
    {byClient(of).map((g) => <ClientGroup key={g.id} g={g} note={(n => `${n} presentation${n == 1 ? "" : "s"}`)(g.items.reduce((a, x) => a + x.l.length, 0))}>{g.items.map((x) => <div key={x.j.id}>{x.l.length ? x.l.map(card) : <NotStarted title={titleOf(x.j)} sub="No design presentation yet" action="+ Presentation" onClick={() => newDeck(x.i)} />}</div>)}</ClientGroup>)}
    {rest.length > 0 && <ClientGroup g={{ name: "Other presentations" }}>{rest.map(card)}</ClientGroup>}
    {!of.length && !rest.length && <div className="card">No presentations yet.</div>}
    <Docs section="designs" title="Design PDFs" cats={["Design proposal", "Presentation", "Proof", "Other"]} hint="Proposals, presentations and proofs from outside this app. Open a presentation to file a PDF under it." />
  </>;
}

const MAX_PAGES = 30;
/** Each picture (or PDF page) is made a JPEG, kept on this device and uploaded to the server, so every device sees it. */
async function upload(d, files, r, k) {
  const list = listOf(d, r, k), fs = [...files];
  if (!fs.length) return;
  let bad = 0, offline = 0, added = 0, cut = "";
  const add = async (blob, name) => {
    const id = "i" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7), f = { id, name };
    await putImg(id, blob);
    try { f.url = await sendImg(blob); } catch (e) { offline++; }
    list.push(f); added++; commit();
  };
  for (const [n, file] of fs.entries()) {
    const name = file.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").slice(0, 40), of = fs.length > 1 ? ` (file ${n + 1} of ${fs.length})` : "";
    try {
      if (file.type == "application/pdf" || /\.pdf$/i.test(file.name)) {
        toast("Reading PDF…" + of);
        const { pages, read } = await pdfToJpegs(new Uint8Array(await file.arrayBuffer()), MAX_PAGES, 1800, async (blob, i, total) => {
          toast(`Adding page ${i} of ${total}…` + of);
          await add(blob, total > 1 ? name + " " + i : name);
        });
        if (pages > read) cut = `Only the first ${read} pages of ${file.name} were added`;
      } else {
        toast("Adding picture…" + of);
        const im = await createImageBitmap(file);
        await add(await toJpeg(im, im.width, im.height), name);
        im.close?.();
      }
    } catch (e) { bad++; }
  }
  commit();
  toast(bad ? `${bad == 1 ? "1 file" : bad + " files"} could not be read. Use JPG, PNG or PDF`
    : offline ? `${offline == 1 ? "1 picture was" : offline + " pictures were"} not uploaded (no connection). They show on this device only`
    : cut || (added == 1 ? "Added" : `${added} pictures added`));
}

function Bucket({ d, r, k, label, hint }) {
  const l = listOf(d, r, k);
  return <>
    <H3>{label}</H3>
    <div className="thumbs">
      {l.map((f, i) => <figure key={f.id}>
        {imgSrc(f) ? <button type="button" className="th-b" aria-label={"Preview " + (f.name || "picture")} onClick={() => showPic(f)}><img src={imgSrc(f)} alt="" /></button> : <div className="noimg" title="This picture was added on another device before pictures were saved online. Open this presentation on that device once to upload it.">Not on this device</div>}
        <In aria-label="Caption" value={f.name} onCommit={(v) => { f.name = v; commit(); }} />
        <span><button aria-label="Move earlier" onClick={() => { if (i) { [l[i - 1], l[i]] = [l[i], l[i - 1]]; commit(); } }}>←</button><button aria-label="Remove" onClick={() => { l.splice(i, 1); commit(); }}>✕</button></span>
      </figure>)}
      <label className="add" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); upload(d, e.dataTransfer.files, r, k); }}>
        <b>+</b><small>{hint}</small><input type="file" accept="image/*,application/pdf" multiple onChange={(e) => { upload(d, e.target.files, r, k); e.target.value = ""; }} />
      </label>
    </div>
  </>;
}

/** 4. Share: puts this presentation's PDF in the client's portal (only clients linked to this project can open it). */
function Shared({ d }) {
  const job = db.jobs[d.job];
  const [list, setList] = useState(null), [busy, setBusy] = useState(""), [who, setWho] = useState(null);
  const load = () => job?.id && request("GET", "/api/admin/shares?job=" + encodeURIComponent(job.id)).then((r) => setList(r.shares), () => setList([]));
  useEffect(() => { load(); }, [job?.id]);
  if (!job) return null;
  const share = async () => {
    if (!allFiles(d).length) { toast("Add at least one 3D view or drawing first."); return; }
    setBusy("Laying out and uploading…");
    try {
      await saveNow();
      const bytes = await (await buildDeck(d)).save();
      const r = await request("POST", `/api/admin/shares?job=${encodeURIComponent(job.id)}&title=${encodeURIComponent(d.title)}`, undefined, { raw: new Blob([bytes], { type: "application/pdf" }) });
      setWho(r.clients || []);
      if (r.clients?.length) { party(); toast("Shared with the client"); } else toast("Saved on the project, but no client login has it yet");
      load();
    } catch (e) { toast(e.message || "Could not share. Try again."); }
    setBusy("");
  };
  const unshare = async (s) => {
    if (!confirm(`Stop sharing "${s.title}"? The client will no longer see it.`)) return;
    try { await request("DELETE", "/api/admin/shares/" + encodeURIComponent(s.id)); toast("No longer shared"); load(); } catch (e) { toast(e.message); }
  };
  return <>
    <H2>4. Share with client</H2>
    <div className="card">
      <p className="m" style={{ marginTop: 0 }}>Adds this presentation as a PDF to the {short(job.name)} project, and turns on "Designs and files" for the clients this project is shared with.</p>
      <button className="p" disabled={!!busy} onClick={share}>{busy || "Share with client"}</button>
      <ShareNote clients={who} what="this presentation" />
      {(list || []).map((s) => <div key={s.id} className="line"><span>{s.title}<small> · shared {dmy(s.createdAt.slice(0, 10))}</small></span><span className="acct"><button onClick={() => openViewer({ title: s.title, name: s.title + (/image/.test(s.mime || "") ? ".jpg" : ".pdf"), load: () => `/api/admin/client-view/${encodeURIComponent(job.id)}/files/${encodeURIComponent(s.id)}` })}>Preview</button><button onClick={() => unshare(s)}>Stop sharing</button></span></div>)}
    </div>
  </>;
}

export function DeckDetail() {
  const { decks, jobs } = useStore();
  const dk = +useParams().id, d = decks[dk];
  const [msg, setMsg] = useState("");
  useEffect(() => {
    if (!d) return;
    loadImgs(d).then(async (got) => {
      if (got) refresh();
      // Pictures added before they were saved online: send them up from the device that has them.
      if (await uploadMissing(d)) { commit(); toast("Pictures saved online, so other devices can see them"); }
    });
  }, [dk]);
  if (!d) return <Navigate to="/designs" replace />;
  const inP = !!jobs[d.job] && isProject(jobs[d.job]), home = inP ? "/projects/" + d.job : "/designs";
  const set = (path, v) => { const p = path.split("."), k = p.pop(); p.reduce((o, x) => o[x], d)[k] = v; commit(); };
  const f = (l, k) => <label>{l}<In value={d[k]} onCommit={(v) => set(k, v)} /></label>;
  const a = (l, path, v, n = 3) => <label>{l}<Area rows={n} value={v} onCommit={(x) => set(path, x)} /></label>;

  const saveDeck = async () => {
    if (!allFiles(d).length) { setMsg("Add at least one 3D view or drawing first."); return; }
    setMsg("Laying out your pages…");
    try {
      const D = await buildDeck(d), bytes = await D.save();
      await saveFile(new Blob([bytes], { type: "application/pdf" }), deckName(d)); setMsg(D.getPageCount() + " page PDF saved."); party();
    } catch (e) { setMsg("The PDF was not saved. Try again."); }
  };

  return <>
    <button onClick={() => go(home)}>← {inP ? titleOf(jobs[d.job]) : "All presentations"}</button>
    <div className="hero banner"><div><small>{d.client}</small><b className="n">{d.title}</b><small>{allFiles(d).length} images · {d.rooms.length} rooms</small></div><button onClick={() => previewDeck(d)}>Preview</button></div>
    <H2>1. Add rooms</H2>
    <div className="chips" style={{ flexWrap: "wrap", padding: 0 }}>{ROOMS.map((n) => <button key={n} onClick={() => { d.rooms.push(room(n)); commit(); }}>+ {n}</button>)}</div>
    {d.rooms.map((r, n) => <div key={n} className="card">
      <div className="row" style={{ flexWrap: "nowrap" }}><In aria-label="Room name" value={r.name} onCommit={(v) => set(`rooms.${n}.name`, v)} style={{ fontWeight: 600 }} /><button aria-label="Remove room" onClick={() => { d.rooms.splice(n, 1); commit(); }}>✕</button></div>
      {KINDS.map(([k, l, h]) => <Bucket key={k} d={d} r={n} k={k} label={l} hint={h} />)}
      <details><summary>Concept note and scope</summary>{a("Why this design", `rooms.${n}.note`, r.note)}{a("What is included, one per line", `rooms.${n}.scope`, r.scope)}</details>
    </div>)}
    <H2>2. Overall floor plan</H2>
    <div className="card"><Bucket d={d} r={-1} k="floor" label="Floor plans" hint="Full home or office layout" /></div>
    <details className="card"><summary>Cover, brief and materials</summary>
      {f("Title", "title")}{f("Client", "client")}{f("Location", "place")}{f("Designer or project lead", "designer")}
      {a("Design brief", "brief", d.brief)}{a("Materials and hardware, one per line", "materials", d.materials, 4)}
      <label className="line check"><input type="checkbox" checked={!!d.price} onChange={(e) => set("price", e.target.checked)} /><span>Include price summary from the quotation</span></label>
    </details>
    <H2>3. Create</H2>
    <p><button className="p" onClick={() => previewDeck(d)}>Preview</button> <button className="p" onClick={saveDeck}>Download PDF</button></p>
    <p id="dmsg" className="m" role="status">{msg}</p>
    <Shared d={d} />
    {d.id && <Docs section="designs" refId={d.id} jobId={jobs[d.job]?.id || ""} title="Design PDFs for this presentation" cats={["Design proposal", "Presentation", "Proof", "Other"]} />}
    <p className="delrow"><DeleteButton onClick={() => confirmDelete({ title: "Delete design presentation?", text: `"${d.title || "Untitled"}" for ${d.client || "this client"} and its pictures will be removed.`, yes: "Delete presentation", onYes: () => later(() => go(home), () => removeAt(db.decks, dk, "Presentation deleted")) })}>Delete this presentation</DeleteButton></p>
  </>;
}
