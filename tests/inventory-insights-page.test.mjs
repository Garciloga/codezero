import test from "node:test";
import assert from "node:assert/strict";
import {summarizeInventoryInsights,parseAlertsPage,appendAlerts,alertsPageCursor,createAlertsPager,compareAlerts} from "../lib/inventory/intelligence.mjs";
const id=n=>`00000000-0000-4000-8000-${String(n).padStart(12,"0")}`;
const LOC=id(900),ORG=id(901);
const kinds=["out_of_stock","low_stock","excess_stock","expired_lot","expiring_lot"];
const alert=(n,extra={})=>({kind:kinds[n%kinds.length],priority:1+(n%4),entity_id:id(n),name:"Producto "+n,facts:{},...extra});
// Corpus in server order: (priority, kind, entity_id, product_id nulls last).
function corpus(n){
 const out=[];
 for(let i=1;i<=n;i++)out.push(alert(i));
 return out.sort(compareAlerts);
}
function pageRpc(all){
 return async(name,args)=>{
  assert.equal(name,"inventory_insights_alerts_page");
  let start=0;
  if(args.p_after!==null){
   const idx=all.findIndex(a=>a.entity_id===args.p_after&&(a.facts.product_id??null)===(args.p_after_product??null));
   assert.notEqual(idx,-1,"cursor must resolve to exactly one alert");
   start=idx+1;
  }
  const items=all.slice(start,start+args.p_limit);
  const more=start+args.p_limit<all.length;
  const last=items[items.length-1];
  return {data:{read_only:true,as_of:"2026-11-25T12:05:00Z",local_date:"2026-11-25",location_id:LOC,scope:"operations",alert_count:all.length,total:all.length,alerts:items,has_more:more,next_cursor:more?last.entity_id:null,next_cursor_product:more?(last.facts.product_id??null):null},error:null};
 };
}
function legacyModel(first,total){
 return summarizeInventoryInsights({read_only:true,as_of:"2026-11-25T12:00:00Z",location_id:LOC,scope:"operations",alert_count:total,alerts:first,transfer_candidates:[],activity_30d:[]},"operations",LOC);
}
test("alerts page parses a valid page and validates order, totals and cursors",()=>{
 const all=corpus(120);const slice=all.slice(0,50);
 const p=parseAlertsPage({read_only:true,as_of:"2026-11-25T12:00:00Z",local_date:"2026-11-25",location_id:LOC,scope:"operations",alert_count:120,total:120,alerts:slice,has_more:true,next_cursor:slice[49].entity_id,next_cursor_product:null}, "operations",LOC,null,null,50);
 assert.equal(p.alerts.length,50);assert.equal(p.total,120);assert.equal(p.hasMore,true);
 assert.throws(()=>parseAlertsPage({read_only:true,as_of:"2026-11-25T12:00:00Z",local_date:"2026-11-25",location_id:LOC,scope:"operations",alert_count:121,total:120,alerts:slice,has_more:true,next_cursor:slice[49].entity_id,next_cursor_product:null},"operations",LOC,null,null,50));
 assert.throws(()=>parseAlertsPage({read_only:true,as_of:"2026-11-25T12:00:00Z",local_date:"2026-11-25",location_id:LOC,scope:"operations",alert_count:120,total:120,alerts:slice,has_more:false,next_cursor:slice[49].entity_id,next_cursor_product:null},"operations",LOC,null,null,50));
 assert.throws(()=>parseAlertsPage({read_only:true,as_of:"2026-11-25T12:00:00Z",local_date:"2026-11-25",location_id:LOC,scope:"operations",alert_count:120,total:120,alerts:[slice[1],slice[0]],has_more:true,next_cursor:slice[0].entity_id,next_cursor_product:null},"operations",LOC,null,null,50));
 assert.throws(()=>parseAlertsPage({read_only:true,as_of:"2026-11-25T12:00:00Z",local_date:"2026-11-25",location_id:LOC,scope:"operations",alert_count:120,total:120,alerts:slice,has_more:true,next_cursor:slice[49].entity_id,next_cursor_product:null},"operations",LOC,null,null,49));
});
test("appendAlerts merges a page and recomputes counts",()=>{
 const all=corpus(250);const model=legacyModel(all.slice(0,200),250);
 assert.equal(model.hasMoreAlerts,true);assert.equal(model.visibleAlerts,200);
 const next=appendAlerts(model,{read_only:true,as_of:"2026-11-25T12:05:00Z",local_date:"2026-11-25",location_id:LOC,scope:"operations",alert_count:250,total:250,alerts:all.slice(200),has_more:false,next_cursor:null,next_cursor_product:null},"operations",LOC,all[199].entity_id,null,50);
 assert.equal(next.visibleAlerts,250);assert.equal(next.hasMoreAlerts,false);assert.equal(next.alertCount,250);
 assert.equal(next.criticalVisible,all.filter(a=>a.priority===1).length);
});
test("appendAlerts rejects a changed total and a non-continuing page",()=>{
 const all=corpus(250);const model=legacyModel(all.slice(0,200),250);
 const page={read_only:true,as_of:"2026-11-25T12:05:00Z",local_date:"2026-11-25",location_id:LOC,scope:"operations",alert_count:251,total:251,alerts:all.slice(200),has_more:false,next_cursor:null,next_cursor_product:null};
 assert.throws(()=>appendAlerts(model,page,"operations",LOC,all[199].entity_id,null,50),/cambiaron/);
 const okPage={...page,alert_count:250,total:250};
 assert.throws(()=>appendAlerts(model,okPage,"operations",LOC,all[198].entity_id,null,50),/no continúa/);
});
test("pager walks 450 alerts in pages of 50 without gaps or repeats",async()=>{
 const all=corpus(450);const pager=createAlertsPager(pageRpc(all),ORG,LOC,"operations",30);
 let model=legacyModel(all.slice(0,200),450);let loads=0;
 while(model.hasMoreAlerts){model=await pager.loadMore(model,50);loads++;}
 assert.equal(loads,5);assert.equal(model.visibleAlerts,450);assert.equal(model.hasMoreAlerts,false);
 assert.deepEqual(model.alerts.map(a=>a.entity_id),all.map(a=>a.entity_id));
 assert.equal(new Set(model.alerts.map(a=>a.priority+"|"+a.kind+"|"+a.entity_id)).size,450);
});
test("same-entity overdue alerts are not skipped at a page boundary",async()=>{
 const orderId=id(700),p1=id(701),p2=id(702);
 const line1={kind:"supplier_order_overdue",priority:2,entity_id:orderId,name:"Proveedor",facts:{product_id:p1,unit_scale:0}};
 const line2={kind:"supplier_order_overdue",priority:2,entity_id:orderId,name:"Proveedor",facts:{product_id:p2,unit_scale:0}};
 const all=[line1,line2].sort(compareAlerts);
 assert.notDeepEqual(all[0].facts.product_id,all[1].facts.product_id);
 const calls=[];const rpc=async(n,a)=>{calls.push(a);return pageRpc(all)(n,a)};
 const pager=createAlertsPager(rpc,ORG,LOC,"operations",30);
 const model=legacyModel([all[0]],2);
 assert.deepEqual(alertsPageCursor(model),{after:orderId,afterProduct:all[0].facts.product_id});
 const next=await pager.loadMore(model,1);
 assert.equal(next.visibleAlerts,2);assert.equal(next.alerts[1].facts.product_id,all[1].facts.product_id);
 assert.equal(calls[0].p_after,orderId);assert.equal(calls[0].p_after_product,all[0].facts.product_id);
});
test("pager maps a 42501 to a permission error",async()=>{
 const pager=createAlertsPager(async()=>({data:null,error:{code:"42501"}}),ORG,LOC,"operations",30);
 const model=legacyModel([alert(1)],2);
 await assert.rejects(()=>pager.loadMore(model,50),/No tienes permiso/);
});
test("legacy summarize still caps at 200 and reports hasMore",()=>{
 const all=corpus(201);
 assert.throws(()=>summarizeInventoryInsights({read_only:true,as_of:"2026-11-25T12:00:00Z",location_id:LOC,scope:"operations",alert_count:201,alerts:all,transfer_candidates:[],activity_30d:[]},"operations",LOC));
 assert.equal(legacyModel(all.slice(0,200),201).hasMoreAlerts,true);
});
