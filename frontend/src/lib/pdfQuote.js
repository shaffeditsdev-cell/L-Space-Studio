// Quotation / invoice PDF, ported line for line from the original makeDoc().
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { siteOf, contactText, ADDRESS, optOf, calc, sumRows, m, r2, dmy, words, termBlocks, splitOf, splitNote, points, HSN, tierName } from "./core.js";
import { getLogoBytes } from "./fx.js";

// Pages are filled to the bottom: a long item continues on the next page instead of moving there whole,
// and Terms follow on the same page when there is room for a start.

export async function makeDoc(q, inv, got, less = 0) {
const T=calc(q),D=await PDFDocument.create(),F=await D.embedFont(StandardFonts.Helvetica),B=await D.embedFont(StandardFonts.HelveticaBold),img=await D.embedPng(await getLogoBytes());
const hex=h=>rgb(...[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255)),pink=hex("#ee3482"),ink=hex("#1e2424"),mute=hex("#626666"),hair=hex("#e2e3e3"),blush=hex("#fdebf3"),white=rgb(1,1,1);
let P,y;const L=48,R=547;
const clean=s=>String(s).replace(/₹/g,"Rs. ").replace(/[–—]/g,"-").replace(/[’‘]/g,"'").replace(/[“”]/g,'"').replace(/×/g,"x").replace(/[^\x20-\x7E\xA0-\xFF]/g,"");
const text=(s,x,yy,o={})=>{s=clean(s);const f=o.b?B:F,z=o.z||8.5;P.drawText(s,{x:o.right?x-f.widthOfTextAtSize(s,z):x,y:yy,size:z,font:f,color:o.c||ink})};
const wrap=(s,w,z=8.5,f=F)=>{const out=[];for(const p of String(s).split("\n").map(clean)){let l="";for(let word of p.split(" ")){while(f.widthOfTextAtSize(word,z)>w){let i=word.length;while(f.widthOfTextAtSize(word.slice(0,i),z)>w)i--;if(l){out.push(l);l=""}out.push(word.slice(0,i));word=word.slice(i)}const t=l?l+" "+word:word;if(f.widthOfTextAtSize(t,z)>w){out.push(l);l=word}else l=t}out.push(l)}return out};
const box=(x,yy,w,h,c)=>P.drawRectangle({x,y:yy,width:w,height:h,color:c});
const rule=(yy,c=hair,t=.7)=>P.drawLine({start:{x:L,y:yy},end:{x:R,y:yy},color:c,thickness:t});
const page=()=>{P=D.addPage([595,842]);box(0,0,10,842,pink);rule(46);text("LSPACE  /  Interior design & construction",L,32,{c:mute,z:7.5});text("www.lspace.in  ·  7550221993  ·  "+D.getPageCount(),R,32,{c:mute,z:7.5,right:1});y=794};
const need=h=>{if(y-h<60){page();return true}return false};
const para=(s,o={})=>{for(const l of wrap(s,o.w||R-L,o.z||8.5,o.b?B:F)){need(13);text(l,o.x||L,y,o);y-=o.lh||12.5}};
const label=(s,x,yy)=>text(s,x,yy,{z:7.5,c:mute});
page();P.drawImage(img,{x:L-4,y:724,width:80,height:80*img.height/img.width});
[ADDRESS,"+91 7550221993","enquiries.lspace@gmail.com",...(q.hideGstin?[]:["GSTIN 33AAJFL6780H1Z2"])].forEach((s,i)=>text(s,R,790-i*12,{right:1,c:mute}));
const opt=inv?"":optOf(q),TT=q.void?"Cancelled invoice":inv?(q.noTax?"Invoice":"Tax invoice"):"Estimated quote";text(TT,L,684,{z:34,b:1,c:rgb(0,0,0)});text(".",L+B.widthOfTextAtSize(TT,34),684,{z:34,b:1,c:pink});
[[inv?"Invoice no":"Quote no",q.no+(q.rev?" R"+q.rev:"")],["Date",dmy(q.date)],[inv?"Due date":"Valid till",dmy(q.expiry)],["Place of supply",q.state=="33"?"Tamil Nadu (33)":"Outside Tamil Nadu"],...(opt?[["Options",tierName(opt)]]:[])].forEach(([a,b],i)=>{const x=(opt?[L,204,284,364,495]:[L,225,320,415])[i];label(a,x,655);wrap(b,(opt?[146,72,72,123,52]:[165,85,85,130])[i],9.5,B).slice(0,2).forEach((l,k)=>text(l,x,641-k*11,{z:9.5,b:1}))});
rule(620);y=600;label(inv?"Billed to":"Prepared for",L,y);y-=16;
y-=10;para(q.client,{b:1,z:24,lh:28});{const S=siteOf(q),ad=[S.addr,q.gstin&&!q.hideGstin?"GSTIN "+q.gstin:""].filter(Boolean).join("\n"),ct=contactText(q);if(S.name){y+=3;para(S.name,{b:1,z:17,lh:21});y+=2}if(ad)para(ad,{z:12,lh:16,c:mute});if(ct)para(ct,{z:10.5,lh:15,b:1})}y-=14;para(q.subject,{z:10,lh:14});y-=12;
let n=0;
for(const s of q.sections.filter(s=>s.items.length)){need(100);box(L,y-14,R-L,24,blush);box(L,y-14,3,24,pink);text(s.name,L+12,y-6,{b:1,z:10});text(m(s.items.reduce((a,x)=>a+r2(x.qty*x.rate),0)),R-10,y-6,{b:1,z:10,right:1});y-=31;
for(const x of s.items){const title=wrap(x.title+(q.showHsn?" (HSN/SAC "+(x.hsn||HSN)+")":""),270,10,B),pts=points(x.desc).flatMap(p=>wrap(p.t,p.n==null?270:252,8,p.n==null?B:F).map((l,i)=>[l,i,p.n]));need(title.length*13+(pts.length<4?pts.length:2)*11+5);
text(String(++n).padStart(2,"0"),L,y,{b:1,z:10,c:pink});text(m(x.qty)+" "+x.unit,420,y,{right:1,z:9});text(m(x.rate),480,y,{right:1,z:9});text(m(r2(x.qty*x.rate)),R,y,{right:1,b:1,z:10});label("Qty",420-F.widthOfTextAtSize("Qty",7.5),y-12);label("Rate",480-F.widthOfTextAtSize("Rate",7.5),y-12);
for(const l of title){need(13);text(l,L+26,y,{b:1,z:10});y-=13}y-=2;
pts.forEach(([l,i,n],k)=>{need(k==pts.length-2||n==null?22:11);if(n==null)text(l,L+26,y,{z:8,b:1});else{if(!i)text(n+".",L+39,y,{z:8,b:1,c:pink,right:1});text(l,L+44,y,{z:8,c:mute})}y-=11});
y-=1;rule(y);y-=15}}
const rows=sumRows(q,T),last=rows.pop();need(rows.length*16+90);
for(const[a,b]of rows){const two=F.widthOfTextAtSize(a,9)>130&&a.includes(" & ");if(two){need(28);text(a.split(" & ")[0]+" &",330,y,{c:mute,z:9});y-=12}text(two?a.split(" & ")[1]:a,330,y,{c:mute,z:9});text(b,R-10,y,{right:1,z:9});y-=16}
box(318,y-20,R-318,32,ink);text(last[0],330,y-8,{c:white,b:1,z:10});text("Rs. "+last[1],R-10,y-9,{c:white,b:1,z:14,right:1});y-=40;
label("Amount in words",L,y);y-=13;para(words(T.t),{b:1});y-=14;
if(inv){need(50);for(const[k,v]of q.void?[["Cancelled on",dmy(q.void)]]:[...(less?[["Credit","-"+m(less)]]:[]),["Received",m(got)],["Balance due","Rs. "+m(Math.max(0,r2(T.t-less-got)))]]){text(k,L,y,{b:1,z:10});text(v,L+200,y,{b:1,z:10,right:1});y-=15}y-=8;if(q.bank){label("Payment details",L,y);y-=13;para(q.bank);y-=8}}else{need(90);label("Payment schedule",L,y);y-=12;{const sp=splitOf(q),n=sp.length,per=Math.min(n,4),bw=(R-L-(per-1)*8)/per;sp.forEach((p,i)=>{if(i&&i%per==0)y-=64;const x=L+(i%per)*(bw+8);box(x,y-52,bw,56,blush);text(p+"%",x+10,y-16,{b:1,z:18,c:pink});text("Rs. "+m(T.t*p/100),x+10,y-31,{b:1,z:9.5});text(splitNote(i,n),x+10,y-43,{z:7.5,c:mute})})}y-=74;
}para(q.notes,{c:mute});y-=28;need(40);text(inv?"Authorised signatory, LSPACE":"For LSPACE",R,y,{right:1,b:1});if(!inv)text("Client acceptance",L,y,{b:1});y-=30;if(!inv)P.drawLine({start:{x:L,y},end:{x:L+150,y},color:ink,thickness:.6});P.drawLine({start:{x:R-150,y},end:{x:R,y},color:ink,thickness:.6});
y-=34;if(y<200)page();text("Terms",L,y-14,{z:26,b:1});text(".",L+B.widthOfTextAtSize("Terms",26),y-14,{z:26,b:1,c:pink});y-=46;
for(const[h,l]of termBlocks(q.terms)){need(40);if(h){text(h,L,y,{b:1,z:9.5,c:pink});y-=14}for(const{n,t}of points(l.join("\n"))){const lines=wrap(t,R-L-18,8.5,n==null?B:F);need(lines.length*12);if(n!=null)text(n+".",L+12,y,{b:1,c:pink,right:1});for(const w of lines){text(w,n==null?L:L+18,y,{b:n==null});y-=12}y-=1}y-=9}
return D}
