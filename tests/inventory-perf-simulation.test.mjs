import test from "node:test";
import assert from "node:assert/strict";
import {performance} from "node:perf_hooks";
import {parseLotPage,toBaseUnits,fromBaseUnits} from "../lib/inventory/lots.mjs";
import {summarizeInventoryInsights,parseAlertsPage,appendAlerts,compareAlerts} from "../lib/inventory/intelligence.mjs";
import {parseReceiptsPage} from "../lib/inventory/purchasing.mjs";
import {parseEquipmentPage} from "../lib/inventory/employee.mjs";
const id=n=>`00000000-0000-4000-8000-${String(n).padStart(12,"0")}`;
const LOC=id(900),ORG=id(901);
function timed(label,fn){const t0=performance.now();const out=fn();const ms=performance.now()-t0;console.log(`PERF ${label}: ${ms.toFixed(1)} ms`);return {out,ms}}
// Synthetic corpora. No database, no network: this measures the client-side
// parsers/paginators only (server EXPLAIN and QA execution are NOT RUN, B2).
function lotCorpus(n){
 const out=[];
 for(let i=1;i<=n;i++)out.push({id:id(i),lot_code:"L"+String(i).padStart(5,"0"),expires_on:`2030-01-${String(1+(i%28)).padStart(2,"0")}`,expired:false,physical:100,reserved:0,available:100});
 return out.sort((a,b)=>a.expires_on===b.expires_on?a.lot_code<b.lot_code?-1:1:a.expires_on<b.expires_on?-1:1);
}
function alertCorpus(n){
 const kinds=["out_of_stock","low_stock","excess_stock","expired_lot","expiring_lot"];
 const out=[];
 for(let i=1;i<=n;i++)out.push({kind:kinds[i%kinds.length],priority:1+(i%4),entity_id:id(i),name:"Producto "+i,facts:{}});
 return out.sort(compareAlerts);
}
function receiptCorpus(n){
 const out=[];
 for(let i=1;i<=n;i++)out.push({id:id(i),line_id:id(100),quantity:5,lot_id:null,delivery_reference:"REM-"+i,received_at:new Date(Date.UTC(2026,10,25,12,0)-i*60000).toISOString(),received_by:"Ana"});
 return out;
}
function assetCorpus(n){
 const out=[];
 for(let i=1;i<=n;i++)out.push({id:id(i),tag:"A"+String(i).padStart(5,"0"),name:"Equipo "+i,serial:"SN"+i,status:"assigned",condition:"good",due_at:null,location_id:LOC,parent_id:null});
 return out.sort((a,b)=>a.tag<b.tag?-1:1);
}
function alertsPage(items,total,startOffset){
 const last=items[items.length-1];const more=startOffset+items.length<total;
 return {read_only:true,as_of:"2026-11-25T12:05:00Z",local_date:"2026-11-25",location_id:LOC,scope:"operations",alert_count:total,total,alerts:items,has_more:more,next_cursor:more?last.entity_id:null,next_cursor_product:null};
}
test("PERF 1,003 lots: page parse from a 1,003-lot corpus",()=>{
 const {out:lots,ms:buildMs}=timed("build 1,003-lot corpus",()=>lotCorpus(1003));
 assert.equal(lots.length,1003);
 const {out:page,ms}=timed("parseLotPage 100/1,003",()=>parseLotPage({items:lots.slice(0,100),total:1003,next_cursor:lots[99].id},100));
 assert.equal(page.items.length,100);assert.equal(page.total,1003);
 assert.ok(buildMs<5000,"corpus build took "+buildMs.toFixed(1)+" ms");
 assert.ok(ms<500,"lot page parse took "+ms.toFixed(1)+" ms");
});
test("PERF 10,000 alerts: legacy summarize + full paged walk",()=>{
 const {out:all,ms:buildMs}=timed("build 10,000-alert corpus",()=>alertCorpus(10000));
 assert.equal(all.length,10000);
 const {out:model,ms:sumMs}=timed("summarizeInventoryInsights 200/10,000",()=>summarizeInventoryInsights({read_only:true,as_of:"2026-11-25T12:00:00Z",location_id:LOC,scope:"operations",alert_count:10000,alerts:all.slice(0,200),transfer_candidates:[],activity_30d:[]},"operations",LOC));
 assert.equal(model.visibleAlerts,200);assert.equal(model.hasMoreAlerts,true);
 let current=model,pages=0;const t0=performance.now();
 while(current.hasMoreAlerts){
  const start=current.alerts.length;
  const slice=all.slice(start,start+100);
  const page=alertsPage(slice,10000,start);
  const last=current.alerts[current.alerts.length-1];
  current=appendAlerts(current,page,"operations",LOC,last.entity_id,null,100);
  pages++;
 }
 const walkMs=performance.now()-t0;
 console.log(`PERF appendAlerts walk 10,000 alerts in ${pages} pages of 100: ${walkMs.toFixed(1)} ms (${(walkMs/pages).toFixed(2)} ms/page)`);
 assert.equal(pages,98);assert.equal(current.visibleAlerts,10000);assert.equal(current.hasMoreAlerts,false);
 assert.ok(buildMs<5000,"corpus build took "+buildMs.toFixed(1)+" ms");
 assert.ok(sumMs<500,"legacy summarize took "+sumMs.toFixed(1)+" ms");
 assert.ok(walkMs<10000,"alerts walk took "+walkMs.toFixed(1)+" ms");
});
test("PERF 10,000 receipts and 10,000 assets: single page parse each",()=>{
 const {out:receipts,ms:buildR}=timed("build 10,000-receipt corpus",()=>receiptCorpus(10000));
 const {out:assets,ms:buildA}=timed("build 10,000-asset corpus",()=>assetCorpus(10000));
 const {out:rp,ms:rpMs}=timed("parseReceiptsPage 100/10,000",()=>parseReceiptsPage({items:receipts.slice(0,100),total:10000,next_cursor:receipts[99].id},100));
 const {out:ap,ms:apMs}=timed("parseEquipmentPage assets 100/10,000",()=>parseEquipmentPage({section:"assets",items:assets.slice(0,100),total:10000,next_cursor:assets[99].id},"assets",100));
 assert.equal(rp.items.length,100);assert.equal(ap.items.length,100);
 assert.ok(buildR<5000&&buildA<5000,"corpus build took "+buildR.toFixed(1)+"/"+buildA.toFixed(1)+" ms");
 assert.ok(rpMs<500,"receipts page parse took "+rpMs.toFixed(1)+" ms");
 assert.ok(apMs<500,"assets page parse took "+apMs.toFixed(1)+" ms");
});
test("PERF 10,000 decimal conversions stay exact",()=>{
 const {ms}=timed("10,000 toBaseUnits/fromBaseUnits round-trips",()=>{
  for(let i=1;i<=10000;i++){const n=toBaseUnits(String(i)+".125",3);assert.equal(fromBaseUnits(n,3),String(i)+".125");}
 });
 assert.ok(ms<1000,"conversions took "+ms.toFixed(1)+" ms");
});
test("PERF parseAlertsPage validates a full page without re-sorting",()=>{
 const all=alertCorpus(1000);
 const {ms}=timed("parseAlertsPage 100/1,000 (sorted input)",()=>parseAlertsPage(alertsPage(all.slice(0,100),1000,0),"operations",LOC,null,null,100));
 assert.ok(ms<500,"alerts page parse took "+ms.toFixed(1)+" ms");
});
