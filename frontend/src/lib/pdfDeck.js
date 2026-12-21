// Design presentation PDF, ported line for line from the original buildDeck().
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { db } from "../store/db.js";
import { calc, sumRows, m, r2, dmy, splitOf, splitName } from "./core.js";
import { getLogoBytes } from "./fx.js";
import { IMG, loadImgs } from "./images.js";

export async function buildDeck(d) {
await loadImgs(d);
const jobs = db.jobs;
const D=await PDFDocument.create(),F=await D.embedFont(StandardFonts.Helvetica),B=await D.embedFont(StandardFonts.HelveticaBold),logo=await D.embedPng(await getLogoBytes());
const hex=h=>rgb(...[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255)),pink=hex("#ee3482"),ink=hex("#1e2424"),white=rgb(1,1,1),mute=hex("#626666"),soft=hex("#f5f6f6"),W=960,H=540;let P;
const clean=s=>String(s).replace(/₹/g,"Rs. ").replace(/[–—]/g,"-").replace(/[’‘]/g,"'").replace(/[“”]/g,'"').replace(/×/g,"x").replace(/[^\x20-\x7E\xA0-\xFF]/g,"");
const text=(s,x,y,z=12,o={})=>{s=clean(s);const f=o.b?B:F;if(o.fit)while(f.widthOfTextAtSize(s,z)>o.fit&&z>8)z--;P.drawText(s,{x:o.right?x-f.widthOfTextAtSize(s,z):x,y,size:z,font:f,color:o.c||ink})};
const wrap=(s,w,z)=>String(s).split("\n").map(clean).flatMap(p=>{const out=[];let l="";for(let word of String(p).split(" ")){while(F.widthOfTextAtSize(word,z)>w){out.push(word.slice(0,40));word=word.slice(40)}const t=l?l+" "+word:word;if(F.widthOfTextAtSize(t,z)>w){out.push(l);l=word}else l=t}out.push(l);return out});
const para=(s,x,y,w,z=13,o={},min=40)=>{for(const part of String(s).split("\n"))for(const l of wrap(part,w,z)){if(y<min)return y;text(l,x,y,z,o);y-=z*1.55}return y};
const box=(x,y,w,h,c)=>P.drawRectangle({x,y,width:w,height:h,color:c});
const page=(bg=white)=>{P=D.addPage([W,H]);box(0,0,W,H,bg)};
const mark=()=>{P.drawImage(logo,{x:W-82,y:18,width:50,height:50*logo.height/logo.width});text("www.lspace.in",40,24,9,{c:mute});text(String(D.getPageCount()),W/2,24,9,{c:mute})};
const head=(title,sub)=>{page();box(40,H-42,60,5,pink);text(title,40,H-76,26,{b:1,fit:640});if(sub)text(sub,W-40,H-72,12,{right:1,c:mute});mark()};
const cache=new Map();
const emb=async f=>{const i=IMG.get(f.id);if(!i)return null;if(!cache.has(f.id))cache.set(f.id,await D.embedJpg(await i.blob.arrayBuffer()));return cache.get(f.id)};
const place=async(f,x,y,w,h,cap)=>{const im=await emb(f);box(x,y,w,h,soft);if(!im){text("Image not available. Add it again.",x+12,y+h/2,11,{c:mute});return}const k=Math.min(w/im.width,h/im.height),iw=im.width*k,ih=im.height*k;P.drawImage(im,{x:x+(w-iw)/2,y:y+(h-ih)/2,width:iw,height:ih});if(cap)text(f.name,x,y-14,10,{c:mute,fit:w})};
const dated=dmy(d.date),first=d.rooms.flatMap(r=>r.views)[0];
page(ink);box(0,0,14,H,pink);if(first&&IMG.get(first.id)){const im=await createImageBitmap(IMG.get(first.id).blob),c=document.createElement("canvas");c.width=980;c.height=1080;const k=Math.max(980/im.width,1080/im.height);c.getContext("2d").drawImage(im,(980-im.width*k)/2,(1080-im.height*k)/2,im.width*k,im.height*k);const b=await new Promise(r=>c.toBlob(r,"image/jpeg",.88));P.drawImage(await D.embedJpg(await b.arrayBuffer()),{x:470,y:0,width:490,height:H})}box(52,H-170,128,128,white);P.drawImage(logo,{x:62,y:H-160,width:108,height:108*logo.height/logo.width});
text(d.title,52,230,36,{b:1,c:white,fit:400});box(52,210,60,5,pink);text(d.client,52,176,20,{c:white,fit:400});text(d.place,52,154,13,{c:white,fit:400});text(dated+(d.designer?"  |  "+d.designer:""),52,60,11,{c:white,fit:400});
head("Your design proposal");para("LSPACE designs and builds interiors, from concept and 3D visualisation to execution and handover.",40,H-130,400,14);text("Design brief",40,H-210,13,{b:1,c:pink});para(d.brief||"As discussed during the site visit.",40,H-232,400,12,{},80);
box(520,80,400,350,soft);text("Inside",546,398,14,{b:1,c:pink});const contents=["Scope of work","Materials and finishes",...(d.floor.length?["Floor plan"]:[]),...d.rooms.map(r=>r.name),...(d.price?["Price summary"]:[]),"Payments, timeline and warranty"];contents.slice(0,15).forEach((c,i)=>text(String(i+1).padStart(2,"0")+"   "+c,546,370-i*20,12,{fit:350}));
for(let i=0;i<Math.max(1,d.rooms.length);i+=5){head("Scope of work");let y=H-130;d.rooms.slice(i,i+5).forEach(r=>{box(40,y-46,880,60,soft);box(40,y-46,4,60,pink);text(r.name,60,y-6,15,{b:1,fit:220});para(r.scope.split("\n").filter(Boolean).join("  /  ")||"As per the drawings and quotation",300,y-4,600,11,{},y-40);y-=70});if(!d.rooms.length)text("Rooms to be confirmed.",40,H-130)}
head("Materials and finishes");let my=H-130;for(const m of d.materials.split("\n").filter(Boolean).slice(0,9)){box(40,my+3,6,6,pink);my=para(m,58,my,840,14,{},70)-10}
for(const f of d.floor){head("Floor plan",f.name);await place(f,40,60,880,390)}
for(const[n,r]of d.rooms.entries()){page(pink);text(String(n+1).padStart(2,"0"),60,330,22,{c:white,b:1});box(60,306,320,3,white);text(r.name,60,250,44,{b:1,c:white,fit:830});box(60,226,320,3,white);text("www.lspace.in",W-40,H-40,11,{right:1,c:white});
if(r.note){head(r.name,"Concept");para(r.note,40,H-130,330,14,{},80);if(r.plans[0])await place(r.plans[0],400,60,520,390);else if(r.views[0])await place(r.views[0],400,60,520,390)}
for(let i=0;i<r.views.length;){const f=r.views[i];if(r.views.length-i>=3){head(r.name,"3D concept views");await place(f,40,75,570,375,1);await place(r.views[i+1],624,270,296,180);await place(r.views[i+2],624,75,296,180);i+=3}else if(r.views.length-i==2){head(r.name,"3D concept views");await place(f,40,100,433,340,1);await place(r.views[i+1],487,100,433,340,1);i+=2}else{head(r.name,"3D concept view");await place(f,40,70,880,380,1);i++}}
for(const f of r.plans){head(r.name,"2D drawing");await place(f,40,70,880,375,1)}
for(let i=0;i<r.finishes.length;i+=8){head(r.name,"Finishes used");const set=r.finishes.slice(i,i+8);for(let k=0;k<set.length;k++){const x=40+(k%4)*223,y=k<4?270:75;await place(set[k],x,y,208,170,1)}}}
const job=jobs[d.job],q=job&&(job.inv||job.q);
if(d.price&&q&&calc(q).t>0){const T=calc(q);head("Price summary",q.no);let y=H-130;for(const s of q.sections.filter(s=>s.items.length).slice(0,9)){text(s.name,40,y,13,{fit:380});text(m(s.items.reduce((a,x)=>a+r2(x.qty*x.rate),0)),500,y,13,{right:1});box(40,y-9,460,1,soft);y-=26}
for(const[a,b]of sumRows(q,T).slice(0,-1)){text(a,40,y,10,{c:mute});text(b,500,y,10,{right:1,c:mute});y-=15}
box(560,250,360,190,ink);text("Grand total, including GST",588,400,12,{c:white});text("Rs. "+m(T.t),588,355,34,{b:1,c:white,fit:310});box(588,335,50,4,pink);para("Detailed item-wise quotation is shared separately.",588,300,300,11,{c:white});
{const sp=splitOf(q),n=sp.length,cw=366/n;sp.forEach((s,i)=>{const x=560+i*cw;box(x,110,cw-6,118,soft);text(s+"%",x+Math.min(12,cw/10),195,n>4?16:24,{b:1,c:pink});text(splitName(i,n),x+Math.min(12,cw/10),170,n>4?9:11,{b:1,fit:cw-14});text(m(T.t*s/100),x+Math.min(12,cw/10),140,n>4?8:10,{fit:cw-14})})}}
head("Payments, timeline and warranty");const col=(x,t,list)=>{box(x,70,280,370,soft);box(x,436,280,4,pink);text(t,x+18,408,15,{b:1});let y=380;for(const l of list)y=para(l,x+18,y,244,12,{},84)-12};
col(40,"Payments",["50% advance on confirmation of the order.","40% running payment at about 50% completion.","10% final payment at 90% completion, before handover."]);col(340,"Timeline",["Interior works: about 30 to 60 days from the purchase order, subject to site conditions and material availability.","Civil work timelines depend on scope."]);col(640,"Warranty",["2 years of basic maintenance.","10 years for manufacturing defects of BWP IS-710.","5 years for manufacturing defects of MR 303."]);
page(ink);box(0,0,W,12,pink);text("Let's build your space.",60,340,40,{b:1,c:white});text("+91 7550221993   |   enquiries.lspace@gmail.com   |   www.lspace.in",60,300,13,{c:white});text("Chintadripet, Chennai 600002",60,278,13,{c:white});
text("Design approval: "+d.client,60,140,13,{c:white,fit:400});box(60,100,260,1,white);text("Signature and date",60,84,10,{c:white});box(640,100,260,1,white);text("For LSPACE",640,84,10,{c:white});
return D}
