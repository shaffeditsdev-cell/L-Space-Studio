// Work schedule maths and the chart drawing, ported from the original.
import { calc, today, SPLIT, TIERS, inRs, quotesOf, okDoc, optOf, hasWork, tierDoc, payments, paid, splitNames } from "./core.js";
import { ICON, schIcons } from "./icons.js";
import { logoImg } from "./fx.js";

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
export function drawSch(j){normalise(j.sch);const s=j.sch,W=Math.max(1684,300+j.sch.tasks.length*108),panels=1,PH=0,extra=!j.noMoney&&phases(j.sch).length?390+Math.max(0,phases(j.sch).length-3)*66:0,H=1191+extra,c=document.createElement("canvas");c.width=W;c.height=H;const x=c.getContext("2d");
const box=(a,b,w,h,col,r=0)=>{x.fillStyle=col;x.beginPath();x.roundRect?x.roundRect(a,b,w,h,r):x.rect(a,b,w,h);x.fill()};
const text=(t,a,b,z,col="#1e2424",bold,align="left",max)=>{x.font=`${bold?700:400} ${z}px Inter, Helvetica, Arial, sans-serif`;x.fillStyle=col;x.textAlign=align;t=String(t);if(max&&x.measureText(t).width>max){while(t.length>1&&x.measureText(t+"…").width>max)t=t.slice(0,-1);t+="…"}x.fillText(t,a,b)};
const a=dnum(s.start),b=dnum(s.end),n=b-a+1,now=dnum(today()),full=d=>dshort(d)+" "+dstr(d).slice(0,4);
const state=t=>t.done>=100?"done":dnum(t.from)<=now&&(dnum(t.to)>=now||t.done>0)?"now":dnum(t.to)<now?"late":"next";
box(0,0,W,H,"#fff");box(0,0,W,200,"#1e2424");
text("Your project timeline"+(j.schLabel?" · "+j.schLabel+" option":""),60,62,26,"#cfd3d3");text(j.name.replace("Sample: ",""),60,126,52,"#fff",1,"left",760);{x.font="400 21px Inter, Helvetica, Arial, sans-serif";const pl=[""];for(const w of String(j.place||"").split(/\s+/)){const t=pl.at(-1)?pl.at(-1)+" "+w:w;if(pl.at(-1)&&x.measureText(t).width>780)pl.push(w);else pl[pl.length-1]=t}pl.slice(0,2).forEach((l,i)=>text(l,60,160+i*27,21,"#cfd3d3",0,"left",780))}
[["We start",full(a),880],["Handover",full(b),1160],["Total",n+" days",1450]].forEach(([k,v,px])=>{text(k,px,92,22,"#cfd3d3");text(v,px,138,34,"#fff",1)});
const p=overall(s),cur=s.tasks.filter(t=>state(t)=="now").map(t=>t.name);
text(p+"% completed",60,252,28,"#1e2424",1);text(finished(s)+" of "+s.tasks.length+" works done",60,310,19,"#626666");box(60,268,360,16,"#eef0f0",8);if(p)box(60,268,Math.max(16,360*p/100),16,"#ee3482",8);
if(cur.length){text("Happening now",480,248,20,"#ee3482",1);const all=cur.join(", ");let hz=26;x.font=`700 ${hz}px Inter, Helvetica, Arial, sans-serif`;while(hz>17&&x.measureText(all).width>600){hz--;x.font=`700 ${hz}px Inter, Helvetica, Arial, sans-serif`}text(x.measureText(all).width>600?cur.length+" works in progress, highlighted below":all,480,281,hz,"#1e2424",1)}
[["Done","#626666"],["Now","#ee3482"],["Next","#f7a6c8"],...(s.tasks.some(t=>state(t)=="late")?[["Pending","#000000"]]:[])].reverse().forEach(([l,col],i)=>{const px=W-150-i*135;box(px,258,22,22,col,11);text(l,px+32,277,21)});
const list=s.tasks,icons=schIcons(list),L=250,R=W-50,per=Math.max(1,Math.ceil(list.length/panels)),cw=(R-L)/per;
const font=z=>x.font=`700 ${z}px Inter, Helvetica, Arial, sans-serif`;
const fit=(t,w,z)=>{font(z);const out=[""];for(let word of String(t).split(/\s+|(?<=[\/&+-])/).filter(Boolean)){while(x.measureText(word).width>w&&word.length>1){let n=word.length-1;while(n>1&&x.measureText(word.slice(0,n)+"-").width>w)n--;if(out.at(-1))out.push("");out[out.length-1]=word.slice(0,n)+"-";out.push("");word=word.slice(n)}const p=out.at(-1),next=p?p+(/[\/-]$/.test(p)?"":" ")+word:word;if(p&&x.measureText(next).width>w)out.push(word);else out[out.length-1]=next}return out};
let z=cw<120?17:20;const words=list.flatMap(t=>t.name.split(/\s+/));while(z>12&&(font(z),words.some(w=>x.measureText(w).width>cw-3)))z--;
const titles=list.map(t=>fit(t.name,cw-3,z)),rows=Math.max(1,...titles.map(l=>l.length)),lh=z+4,drop=Math.max(300,1060-72-rows*lh-86-340);
for(let panel=0;panel<panels;panel++){const top=340+panel*PH,base=top+drop,dateY=base+72+(rows-1)*lh+42,Y=d=>base-drop*(d-a)/n,first=panel*per;
const ph=phases(s);ph.forEach((p,i)=>{const y1=Y(p.t+1),h=Y(p.f)-y1;box(L,y1,R-L,h,i%2?"#f1f3f3":"#fafbfb");box(40,y1+2,96,Math.max(4,h-4),"#1e2424",12);
const mid=y1+h/2;if(h>=80){text(p.name,88,mid-14,20,"#fff",1,"center",88);text(dshort(p.f),88,mid+9,15,"#fff",0,"center",90);if(p.t>p.f)text("to "+dshort(p.t),88,mid+29,15,"#fff",0,"center",90)}else if(h>=18)text(p.name,88,mid+5,Math.min(18,h-5),"#fff",1,"center",88);if(i)box(40,Y(p.f)-1,R-40,2,"#9aa0a0")});
const step=n<=35?7:n<=100?14:n<=300?30:90;for(let d=a;d<=b+1;d+=step){if(b+1-d<step*.5&&d!=a)continue;box(L,Y(d),R-L,1,"#e6e9e9");text(dshort(d),L-18,Y(d)+7,19,"#626666",0,"right")}
box(L,top,R-L,1,"#1e2424");text(dshort(b),L-18,top+7,19,"#1e2424",1,"right");box(L,base,R-L,2,"#1e2424");
list.slice(first,first+per).forEach((t,q)=>{const i=first+q,st=state(t),f=dnum(t.from),e=dnum(t.to),mid=L+cw*q+cw/2,bw=Math.min(84,cw*.62),y1=Y(e+1),h=Math.max(14,Y(f)-y1),col={done:"#626666",now:"#ee3482",next:"#f7a6c8",late:"#000000"}[st];
if(st=="now")box(L+cw*q+3,top,cw-6,dateY+62-top,"#fdeaf2",14);
box(mid-bw/2,y1,bw,h,col,10);const days=(e-f+1)+(e>f?" days":" day");text(st=="done"?"✓ "+days:days,mid,y1-10,cw<110?15:18,"#1e2424",1,"center",cw-4);
x.save();x.translate(mid-17,base+14);x.scale(34/24,34/24);x.strokeStyle=st=="now"?"#ee3482":"#1e2424";x.lineWidth=1.6;x.lineCap=x.lineJoin="round";x.stroke(new Path2D(ICON[icons[i]]));x.restore();titles[i].forEach((l,k)=>text(l,mid,base+72+k*lh,z,"#1e2424",1,"center"));
text(dshort(f),mid,dateY,cw<110?18:23,st=="now"?"#ee3482":"#1e2424",1,"center");if(e>f){text("to",mid,dateY+22,16,"#626666",0,"center");text(dshort(e),mid,dateY+48,cw<110?18:23,st=="now"?"#ee3482":"#1e2424",1,"center")}});
}
if(extra){const P=payPlan(j),ph=phases(s),y=1078,C=[84,250,640,880,1120,1360,W-84],money=v=>P.total?inRs(v):"-";text("Phase-wise payments",60,y+30,26,"#1e2424",1);text(P.total?"Project value "+inRs(P.total):"Project value to be confirmed",W-60,y+30,22,"#1e2424",1,"right");
box(60,y+46,W-120,44,"#1e2424",10);["Phase","Dates and when to release","Share","To release","Received","Balance","Status"].forEach((t,i)=>text(t,C[i],y+75,19,"#fff",1,i>1?"right":"left"));
ph.forEach((p,i)=>{const t=y+94+i*66,b=t+40;box(60,t,W-120,64,i%2?"#fff":"#f6f7f7",8);text(p.name,C[0],b,22,"#1e2424",1);text(p.t>p.f?dshort(p.f)+" to "+dshort(p.t):dshort(p.f),C[1],t+27,20,"#1e2424",1);text(P.when[i],C[1],t+51,16,"#626666");
text(P.pct[i]+"%",C[2],b,21,"#626666",0,"right");text(money(P.due[i]),C[3],b,23,"#1e2424",1,"right");text(P.rec[i]?inRs(P.rec[i]):"-",C[4],b,23,"#1e2424",0,"right");text(money(P.bal[i]),C[5],b,23,P.bal[i]?"#ee3482":"#1e2424",1,"right");text(P.state[i]=="Paid"?"✓ Paid":P.state[i]||"-",C[6],b,20,P.state[i]=="Paid"?"#1e2424":"#ee3482",1,"right")});
const t=y+96+ph.length*66;box(60,t,W-120,52,"#fdeaf2",8);text("Total",C[0],t+34,22,"#1e2424",1);text(P.sum+"%",C[2],t+34,21,"#1e2424",1,"right");text(money(P.total),C[3],t+34,23,"#1e2424",1,"right");text(inRs(P.got),C[4],t+34,23,"#1e2424",1,"right");text(money(P.balance),C[5],t+34,23,"#ee3482",1,"right");
const notes=[P.moved?"Payments are adjusted against the oldest unpaid phase first.":"",P.extra?"Received above project value: "+inRs(P.extra)+".":""].filter(Boolean).join(" ");if(notes)text(notes,60,t+78,17,"#626666")}
x.translate(0,extra);box(60,1078,W-120,1,"#e6e9e9");if(logoImg.complete&&logoImg.naturalWidth){const h=96,w=h*logoImg.naturalWidth/logoImg.naturalHeight;x.drawImage(logoImg,56,1086,w,h)}
const sym=(name,px,py)=>{x.save();box(px,py,36,36,"#ee3482",18);x.translate(px+8,py+8);x.scale(20/24,20/24);x.strokeStyle="#fff";x.lineWidth=2;x.lineCap=x.lineJoin="round";x.stroke(new Path2D(ICON[name]));x.restore()};
text("+91 7550221993",W-460,1130,22,"#1e2424",1);sym("phone",W-506,1104);text("www.lspace.in",W-60,1130,22,"#1e2424",1,"right");x.font="700 22px Inter, Helvetica, Arial, sans-serif";sym("globe",W-60-x.measureText("www.lspace.in").width-46,1104);
text("Dates may change with site conditions, material availability, payments or design changes.",190,1126,17,"#626666",0,"left",W-190-540);text("Updated "+full(now),190,1156,17,"#626666");return c}
