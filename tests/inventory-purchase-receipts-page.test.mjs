import test from "node:test";
import assert from "node:assert/strict";
import {parseOrder,parseReceiptsPage,createPurchasing} from "../lib/inventory/purchasing.mjs";
const id=n=>`00000000-0000-4000-8000-${String(n).padStart(12,"0")}`;
const ORG=id(901),ORDER=id(902);
const receipt=(n,minutesAgo)=>({id:id(n),line_id:id(100),quantity:5,lot_id:null,delivery_reference:"REM-"+n,received_at:new Date(Date.UTC(2026,10,25,12,0)-minutesAgo*60000).toISOString(),received_by:"Ana"});
// Receipts in server order: received_at desc, id desc.
function corpus(n){const out=[];for(let i=1;i<=n;i++)out.push(receipt(i,i));return out;}
function orderWith(receipts,extra={}){
 return {id:ORDER,status:"partial",currency:"MXN",expected_on:"2026-12-01",created_at:"2026-11-20T10:00:00Z",approved_at:null,location_id:id(903),scope:"operations",
  supplier:{id:id(904),name:"Proveedor",lead_days:3,payment_terms:null},requested_by:"Luis",approved_by:null,
  lines:[{id:id(100),product_id:id(101),product_name:"Papel",sku:"PAP",unit:"pieza",unit_scale:0,tracks_lots:false,ordered:1000,received:650,unit_cost_minor:null,terms:null}],
  receipts,can_edit:false,can_submit:false,can_approve:false,can_cancel:false,can_receive:true,...extra};
}
function pageRpc(all){
 return async(name,args)=>{
  assert.equal(name,"inventory_purchase_receipts_page");
  const start=args.p_after===null?0:all.findIndex(r=>r.id===args.p_after)+1;
  if(args.p_after!==null&&start===0)return {data:null,error:{code:"22023"}};
  const items=all.slice(start,start+args.p_limit);
  return {data:{items,total:all.length,next_cursor:all.length>start+args.p_limit?items[items.length-1].id:null},error:null};
 };
}
test("parseOrder accepts the new capped shape and the old shape",()=>{
 const first=corpus(130).slice(0,50);
 const d=parseOrder(orderWith(first,{receipt_total:130,receipts_next_cursor:first[49].id}));
 assert.equal(d.receipt_total,130);assert.equal(d.receipts.length,50);
 assert.equal(parseOrder(orderWith(corpus(3))).receipts.length,3);
 assert.equal(parseOrder(orderWith([],{receipt_total:0,receipts_next_cursor:null})).receipt_total,0);
});
test("parseOrder rejects inconsistent receipt totals and cursors",()=>{
 const first=corpus(130).slice(0,50);
 assert.throws(()=>parseOrder(orderWith(first,{receipt_total:49,receipts_next_cursor:first[49].id})),/Orden inválida/);
 assert.throws(()=>parseOrder(orderWith(first,{receipt_total:130,receipts_next_cursor:null})),/Orden inválida/);
 assert.throws(()=>parseOrder(orderWith(first,{receipt_total:50,receipts_next_cursor:first[49].id})),/Orden inválida/);
 assert.throws(()=>parseOrder(orderWith(corpus(60).slice(0,50),{receipt_total:60,receipts_next_cursor:id(51)})),/Orden inválida/);
});
test("receipts page parses and validates recency order",()=>{
 const all=corpus(130);
 const p=parseReceiptsPage({items:all.slice(0,50),total:130,next_cursor:all[49].id},50);
 assert.equal(p.items.length,50);assert.equal(p.total,130);
 assert.throws(()=>parseReceiptsPage({items:[all[1],all[0]],total:130,next_cursor:null},50));
 assert.throws(()=>parseReceiptsPage({items:all.slice(0,50),total:49,next_cursor:null},50));
 assert.throws(()=>parseReceiptsPage({items:all.slice(0,50),total:130,next_cursor:"x"},50));
 assert.throws(()=>parseReceiptsPage({items:all.slice(0,50),total:130,next_cursor:null},49));
});
test("readReceipts calls the page RPC and maps 42501",async()=>{
 const calls=[];const rpc=async(n,a)=>{calls.push([n,a]);return {data:{items:[receipt(1,1)],total:1,next_cursor:null},error:null}};
 const p=createPurchasing(rpc,ORG);
 const page=await p.readReceipts(ORDER,null,50);
 assert.equal(page.total,1);
 assert.deepEqual(calls[0],["inventory_purchase_receipts_page",{p_org:ORG,p_order:ORDER,p_after:null,p_limit:50}]);
 await assert.rejects(()=>p.readReceipts(ORDER,"bad"),/Historial de recepciones inválido/);
 await assert.rejects(()=>p.readReceipts(ORDER,null,101),/Historial de recepciones inválido/);
 const denied=createPurchasing(async()=>({data:null,error:{code:"42501"}}),ORG);
 await assert.rejects(()=>denied.readReceipts(ORDER),/No tienes acceso/);
});
test("receipt pages walk 130 receipts without gaps or repeats",async()=>{
 const all=corpus(130);const p=createPurchasing(pageRpc(all),ORG);
 const seen=[];let after=null,pages=0;
 do{const page=await p.readReceipts(ORDER,after,50);seen.push(...page.items);assert.equal(page.total,130);after=page.nextCursor;pages++;}
 while(after!==null);
 assert.equal(pages,3);assert.equal(seen.length,130);
 assert.deepEqual(seen.map(r=>r.id),all.map(r=>r.id));
});
