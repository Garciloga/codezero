// Minimal, dependency-free text PDF (A4, Helvetica, WinAnsi). Only text; no external services.
const W=595,H=842,M=56,LH=14;
const WIN={"€":128,"‚":130,"„":132,"…":133,"‘":145,"’":146,"“":147,"”":148,"•":149,"–":150,"—":151};
function encode(text){
 const out=[];
 for(const ch of String(text).normalize("NFC")){
  const c=ch.codePointAt(0);
  let b=WIN[ch]??(c<256?c:63);
  if(b<32)b=32;
  if(b===40||b===41||b===92)out.push(92);
  out.push(b);
 }
 return out;
}
/** Approximate Helvetica width in points (good enough for wrapping). */
function width(text,size){let w=0;for(const ch of text)w+=("ilI.,;:'|!".includes(ch)?0.28:"mwMW".includes(ch)?0.85:ch===" "?0.28:ch===ch.toUpperCase()&&/[A-ZÁÉÍÓÚÑ]/.test(ch)?0.67:0.53);return w*size}
function wrap(text,size,max){
 const words=String(text).split(/\s+/).filter(Boolean),lines=[];let cur="";
 for(const w of words){const next=cur?cur+" "+w:w;if(width(next,size)<=max||!cur)cur=next;else{lines.push(cur);cur=w}}
 if(cur)lines.push(cur);return lines.length?lines:[""];
}
/** blocks: {text,size?,bold?,gap?} */
function buildPdf(blocks,{title="Documento"}={}){
 const pages=[[]];let y=H-M;
 for(const b of blocks){
  const size=b.size??10,lh=Math.max(LH,size*1.35);
  if(b.gap)y-=b.gap;
  for(const line of wrap(b.text??"",size,W-2*M)){
   if(y<M+lh){pages.push([]);y=H-M}
   pages[pages.length-1].push({line,size,bold:!!b.bold,y});y-=lh;
  }
 }
 const objs=[];const add=s=>{objs.push(s);return objs.length};
 const catalog=add(null),pagesId=add(null),font=add([..."<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>"].map(c=>c.charCodeAt(0))),bold=add([..."<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>"].map(c=>c.charCodeAt(0)));
 const kids=[];
 pages.forEach((p,i)=>{
  const bytes=[];const push=s=>{for(const c of s)bytes.push(c.charCodeAt(0))};
  for(const l of p){push(`BT /${l.bold?"F2":"F1"} ${l.size} Tf ${M} ${l.y.toFixed(2)} Td (`);bytes.push(...encode(l.line));push(") Tj ET\n")}
  push(`BT /F1 8 Tf ${M} 28 Td (`);bytes.push(...encode(`${title} · Página ${i+1} de ${pages.length}`));push(") Tj ET\n");
  const stream=add([...`<< /Length ${bytes.length} >>\nstream\n`].map(c=>c.charCodeAt(0)).concat(bytes,[..."\nendstream"].map(c=>c.charCodeAt(0))));
  kids.push(add([...`<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /F1 ${font} 0 R /F2 ${bold} 0 R >> >> /Contents ${stream} 0 R >>`].map(c=>c.charCodeAt(0))));
 });
 objs[catalog-1]=[...`<< /Type /Catalog /Pages ${pagesId} 0 R >>`].map(c=>c.charCodeAt(0));
 objs[pagesId-1]=[...`<< /Type /Pages /Kids [${kids.map(k=>k+" 0 R").join(" ")}] /Count ${kids.length} >>`].map(c=>c.charCodeAt(0));
 const out=[..."%PDF-1.4\n%\xe2\xe3\xcf\xd3\n"].map(c=>c.charCodeAt(0));const offsets=[];
 objs.forEach((o,i)=>{offsets.push(out.length);out.push(...[...`${i+1} 0 obj\n`].map(c=>c.charCodeAt(0)),...o,...[..."\nendobj\n"].map(c=>c.charCodeAt(0)))});
 const xref=out.length;
 let tail=`xref\n0 ${objs.length+1}\n0000000000 65535 f \n`+offsets.map(o=>String(o).padStart(10,"0")+" 00000 n \n").join("")+`trailer\n<< /Size ${objs.length+1} /Root ${catalog} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
 out.push(...[...tail].map(c=>c.charCodeAt(0)));
 return Uint8Array.from(out);
}
export {buildPdf,encode,wrap};
