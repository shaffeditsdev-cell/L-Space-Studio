// Work schedule maths, ported from the original. The chart is drawn in chart.js.
import { calc, today, SPLIT, TIERS, inRs, quotesOf, okDoc, optOf, hasWork, tierDoc, payments, paid, splitNames, invView } from "./core.js";

export const DAY=864e5,dnum=s=>Math.round(Date.parse(s+"T00:00:00Z")/DAY),dstr=n=>new Date(n*DAY).toISOString().slice(0,10),MON="Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" "),dshort=n=>{const d=new Date(n*DAY);return d.getUTCDate()+" "+MON[d.getUTCMonth()]};
export const TRADES=[["Site preparation and marking",0,.08],["Civil work",.05,.25],["Electrical wiring",.12,.35],["Plumbing",.15,.32],["False ceiling",.28,.48],["Carpentry work",.35,.75],["Laminates and finishes",.6,.82],["Painting",.68,.9],["Electrical fittings and lights",.82,.93],["Deep cleaning and handover",.92,1]];
export function autoPlan(j){const s=j.sch,a=dnum(s.start),n=dnum(s.end)-a+1;s.tasks=TRADES.map(([name,f,t])=>{const x=Math.min(n-1,Math.floor(f*n));return{name,from:dstr(a+x),to:dstr(a+Math.max(x,Math.ceil(t*n)-1)),done:0}})}
export const overall=s=>{const l=s.tasks;if(s.mode=="own"&&s.own!=null)return s.own;if(!l.length)return 0;let w=0,d=0;for(const t of l){const n=s.mode=="days"?dnum(t.to)-dnum(t.from)+1:1;w+=n;d+=n*t.done}return Math.floor(d/w)};
export const finished=s=>s.tasks.filter(t=>t.done>=100).length;
export const okDate=v=>/^20[2-9]\d-\d\d-\d\d$/.test(v);
export function normalise(s){for(const t of s.tasks)if(t.from>t.to)[t.from,t.to]=[t.to,t.from];if(s.tasks.length){s.start=s.tasks.reduce((m,t)=>t.from<m?t.from:m,s.tasks[0].from);s.end=s.tasks.reduce((m,t)=>t.to>m?t.to:m,s.tasks[0].to);if(s.ph&&s.ph.length){if(s.ph[0][0]<s.start)s.start=s.ph[0][0];if(s.ph.at(-1)[1]>s.end)s.end=s.ph.at(-1)[1]}}}
export function phases(s){if(s.ph&&s.ph.length)return s.ph.map(([f,t],i)=>({name:"Phase "+(i+1),f:dnum(f),t:dnum(t)}));const a=dnum(s.start),b=dnum(s.end),n=b-a+1;if(n<3)return[];const cl=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
const two=cl(s.p2?dnum(s.p2):a+Math.round(n/3),a+1,b-1),three=cl(s.p3?dnum(s.p3):a+Math.round(2*n/3),two+1,b);
return[[a,two-1],[two,three-1],[three,b]].map(([f,t],i)=>({name:"Phase "+(i+1),f,t}))}
export const OPTS = ["High", "Mid", "Low"]; // same as TIERS in core.js, which may not have loaded yet here
/* High / Mid / Low: j.sch is the schedule in use (project progress and the client portal read it); the others wait in j.schAlts.
 * Until a schedule is given an option, it counts as the option of the project's main quotation. */
export const schOpt = (j) => j.sch?.opt || (optOf(j.q) && (j.q.okTier || optOf(j.q)));
export const schFor = (j, o) => (o && o !== schOpt(j) && (j.schAlts || []).find((s) => s.opt === o)) || j.sch;
/** The project as seen through one of its schedules; the maths and the chart work on this. */
export const schView = (j, s) => ({ ...j, sch: s, schAlt: s !== j.sch, schLabel: s === j.sch ? schOpt(j) : s.opt });
/** Where a schedule's project value comes from: { q } is the quotation or invoice as saved, { doc } the same seen at this
 *  schedule's option. Never another option's amount. */
export function schSource(j) {
  const o = "schLabel" in j ? j.schLabel : schOpt(j), named = o && quotesOf(j).map((x) => x.q).find((q) => optOf(q) && hasWork(q, o)), match = named ? { q: named, doc: tierDoc(named, o) } : null;
  if (j.schAlt) return match;
  return j.inv ? { q: j.inv, doc: j.inv } : match || (!j.q || (o && optOf(j.q)) ? null : { q: j.q, doc: okDoc(j.q) });
}
export const schQuote = (j) => schSource(j)?.doc || null;
/** Another option's schedule, starting from the works, dates and shares of this one. Progress and money are not copied. */
export function copyOption(s, opt) {
  const { before, value, rec, paid, own, mode, ...c } = JSON.parse(JSON.stringify(s));
  return { ...c, opt, ...(mode && mode !== "own" ? { mode } : {}), tasks: c.tasks.map((t) => ({ ...t, done: 0 })) };
}
/** The phase a recorded payment belongs to: typed on the schedule (p.ph), or by name (Advance, Running, Final). -1: none. */
export const phaseOf = (p, np) => { const k = p.ph != null ? +p.ph : splitNames(np).indexOf(p.towards); return k >= 0 && k < np ? k : -1; };
/** Money received per phase, in paise. The project's payments (j.pay, Project › Billing › Payments) are the only record of money;
 *  s.rec and s.paid are amounts typed here before that, still shown until the project has a payment.
 *  Payments that name no phase fill the phases in order. */
function received(j, np, due) {
  j = invView(j); // the schedule follows the project's first invoice; the others have their own payments
  const P = (v) => Math.round((+v || 0) * 100), rec = Array(np).fill(0), l = payments(j).map((p) => ({ ...p, amount: (+p.amount || 0) + (+p.tds || 0) })).filter((p) => p.amount), s = j.sch;
  if (j.schAlt) return rec;
  let loose = 0;
  if (l.length) for (const p of l) { const k = phaseOf(p, np); if (k >= 0) rec[k] += P(p.amount); else loose += P(p.amount); }
  else if (j.stage >= 4 && paid(j) > 0) loose = P(paid(j));
  else return due.map((d, i) => (s.rec ? P(s.rec[i]) : s.paid?.[i] ? d : 0));
  for (let i = 0; i < np && loose > 0; i++) { const a = Math.min(loose, Math.max(0, due[i] - rec[i])); rec[i] += a; loose -= a; }
  for (let i = np - 1; i >= 0 && loose < 0; i--) { const a = Math.min(-loose, rec[i]); rec[i] -= a; loose += a; } // money paid back comes off the latest phase
  if (loose > 0) rec[due.some(Boolean) ? np - 1 : 0] += loose;
  return rec;
}
export function payPlan(j){const s=j.sch,q=schQuote(j),P=v=>Math.round(v*100),total=P(s.value!=null?s.value:!j.schAlt&&!j.inv&&+j.setValue>0?+j.setValue:q?calc(q).t:0),np=phases(s).length||3,own=q&&Array.isArray(q.split)&&q.split.length==np?q.split.map(v=>+v||0):null,pct=(s.pay&&s.pay.length==np?s.pay:own?own:np==3?[...SPLIT]:Array.from({length:np},(_,i)=>i<np-1?Math.floor(100/np):100-Math.floor(100/np)*(np-1))),sum=Math.round(pct.reduce((a,b)=>a+b,0)*100)/100;
const due=pct.map(p=>Math.round(total*p/100));if(sum==100)due[np-1]=total-due.slice(0,-1).reduce((a,b)=>a+b,0);
const rec=received(j,np,due),got=rec.reduce((a,b)=>a+b,0);
let left=got;const applied=due.map(d=>{const a=Math.min(d,left);left-=a;return a}),bal=due.map((d,i)=>d-applied[i]);
return{total:total/100,pct,sum,due:due.map(v=>v/100),rec:rec.map(v=>v/100),bal:bal.map(v=>v/100),applied:applied.map(v=>v/100),got:got/100,balance:Math.max(0,total-got)/100,extra:total?Math.max(0,got-total)/100:0,
moved:total>0&&rec.some((r,i)=>r*1!=applied[i]),when:pct.map((_,i)=>i==0?"Advance, before work starts":i==np-1?"Final, before handover":"Before Phase "+(i+2)+" starts"),
state:due.map((d,i)=>!total||!d?"":bal[i]==0?"Paid":applied[i]>0?"Part paid":"Due")}}
