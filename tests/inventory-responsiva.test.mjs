import test from "node:test";
import assert from "node:assert/strict";
import {buildPdf,encode} from "../lib/inventory/pdf.mjs";
import {responsivaBlocks,SIGN_KIND} from "../lib/inventory/responsiva.mjs";
const src={kind:"delivery",organization_name:"Empresa QA",location_name:"Oficina",signer_id:"u",signer_name:"Ana Pérez",asset:{tag:"LAP-1",name:"Laptop",manufacturer:"Marca",model:"X1",serial:"SN123",condition:"good",due_at:null},event_at:"2026-11-24T18:00:00Z",accessories:[{tag:"CH-1",name:"Cargador",serial:"CHG9",condition:"good"}]};
const text=b=>b.map(x=>x.text).join("\n");
test("delivery letter contains every required field and never claims to be signed",()=>{
 const t=text(responsivaBlocks("delivery",src));
 for(const s of ["Empresa QA","Ana Pérez","Laptop","LAP-1","Marca","X1","SN123","Cargador","CHG9","Bueno","Fecha de entrega","Responsabilidades","pendiente de firma"])assert.ok(t.includes(s),s);
 assert.match(t,/No se considera firmado/);
});
test("each document kind has its title and signature mode",()=>{
 assert.equal(SIGN_KIND.return,"ACKNOWLEDGE");assert.equal(SIGN_KIND.delivery,"SIGN");
 assert.match(text(responsivaBlocks("loan",{...src,kind:"loan",asset:{...src.asset,due_at:"2026-12-01T00:00:00Z"}})),/Fecha límite de devolución/);
 assert.match(text(responsivaBlocks("damage",{...src,kind:"damage"},{damageNote:"Pantalla rota"})),/Pantalla rota/);
 assert.throws(()=>responsivaBlocks("delivery",{...src,kind:"loan"}));
});
test("PDF is structurally valid with exact xref offsets and Spanish characters",()=>{
 const bytes=buildPdf(responsivaBlocks("delivery",src),{title:"Responsiva"});
 const s=Buffer.from(bytes).toString("latin1");
 assert.ok(s.startsWith("%PDF-1.4"));assert.ok(s.trimEnd().endsWith("%%EOF"));
 const start=Number(/startxref\n(\d+)/.exec(s)[1]);assert.equal(s.slice(start,start+4),"xref");
 const offs=[...s.slice(start).matchAll(/^(\d{10}) 00000 n $/gm)].map(m=>Number(m[1]));
 offs.forEach((o,i)=>assert.equal(s.slice(o,o+`${i+1} 0 obj`.length),`${i+1} 0 obj`));
 assert.ok(s.includes("P\xe9rez"));assert.deepEqual(encode("(a)"),[92,40,97,92,41]);
});
test("long content paginates",()=>{const many=Array.from({length:120},(_,i)=>({text:"Línea "+i}));const s=Buffer.from(buildPdf(many)).toString("latin1");assert.match(s,/\/Count [2-9]/);});
