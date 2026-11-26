import test from "node:test";
import assert from "node:assert/strict";
import {parseEquipmentPage,mergeEquipmentPages,loadEquipmentPage,buildChecklist} from "../lib/inventory/employee.mjs";
const id=n=>`00000000-0000-4000-8000-${String(n).padStart(12,"0")}`;
const ORG=id(901),EMP=id(902);
const asset=(n,extra={})=>({id:id(n),tag:"A"+String(n).padStart(3,"0"),name:"Equipo "+n,serial:"SN"+n,status:"assigned",condition:"good",due_at:null,location_id:id(900),parent_id:null,...extra});
const doc=(n,assetId)=>({asset_id:assetId,asset_tag:"A"+String(n).padStart(3,"0"),kind:"delivery",created_at:"2026-11-25T10:00:00Z",signature_status:"PENDING",signature_kind:"delivery"});
const incident=(n,assetId)=>({id:id(500+n),asset_tag:"A"+String(n).padStart(3,"0"),kind:"damage",description:"Pantalla rota "+n,created_at:"2026-11-25T09:00:00Z"});
function dossierRpc({assets,documents,incidents}){
 const bySection={assets:[...assets].sort((a,b)=>a.tag<b.tag?-1:1),documents,incidents};
 return async(name,args)=>{
  assert.equal(name,"inventory_employee_equipment_page");
  const rows=bySection[args.p_section];
  const start=args.p_after===null?0:rows.findIndex(r=>(r.id??r.asset_id)===args.p_after)+1;
  if(args.p_after!==null&&start===0)return {data:null,error:{code:"22023"}};
  const items=rows.slice(start,start+args.p_limit);
  return {data:{section:args.p_section,items,total:rows.length,next_cursor:rows.length>start+args.p_limit?items[items.length-1].id??null:null},error:null};
 };
}
test("equipment page parses each section and validates totals and cursors",()=>{
 const p=parseEquipmentPage({section:"assets",items:[asset(1),asset(2)],total:120,next_cursor:asset(2).id},"assets",50);
 assert.equal(p.items.length,2);assert.equal(p.total,120);
 assert.throws(()=>parseEquipmentPage({section:"assets",items:[asset(1)],total:120,next_cursor:null},"documents",50));
 assert.throws(()=>parseEquipmentPage({section:"assets",items:[asset(1)],total:0,next_cursor:null},"assets",50));
 assert.throws(()=>parseEquipmentPage({section:"assets",items:[asset(1)],total:120,next_cursor:"x"},"assets",50));
 assert.throws(()=>parseEquipmentPage({section:"assets",items:[{...asset(1),cost:5}],total:120,next_cursor:null},"assets",50));
 assert.throws(()=>parseEquipmentPage({section:"incidents",items:[{...incident(1,id(1)),kind:"fire"}],total:1,next_cursor:null},"incidents",50));
 assert.throws(()=>parseEquipmentPage({section:"documents",items:[doc(1,id(1))],total:1,next_cursor:null},"documents",0));
});
test("mergeEquipmentPages rebuilds a dossier the checklist can use",()=>{
 const merged=mergeEquipmentPages({
  assets:{section:"assets",items:[asset(1),asset(2,{parent_id:id(1)})],total:2,nextCursor:null},
  documents:{section:"documents",items:[doc(1,id(1))],total:1,nextCursor:null},
  incidents:{section:"incidents",items:[incident(1,id(1))],total:1,nextCursor:null}});
 assert.equal(merged.dossier.assets.length,2);assert.equal(merged.hasMore,false);
 const c=buildChecklist("onboarding",merged.dossier);
 assert.ok(c.items.some(i=>i.key==="acc:"+id(2)));assert.ok(c.items.some(i=>i.key==="inc:"+id(501)));
 assert.equal(merged.totals.assets,2);
 const partial=mergeEquipmentPages({
  assets:{section:"assets",items:[asset(1)],total:2,nextCursor:id(2)},
  documents:{section:"documents",items:[],total:0,nextCursor:null},
  incidents:{section:"incidents",items:[],total:0,nextCursor:null}});
 assert.equal(partial.hasMore,true);assert.equal(partial.shown.assets,1);assert.equal(partial.totals.assets,2);
});
test("loadEquipmentPage calls the page RPC per section and maps 42501",async()=>{
 const calls=[];const rpc=async(n,a)=>{calls.push([n,a]);return {data:{section:"assets",items:[asset(1)],total:1,next_cursor:null},error:null}};
 const p=await loadEquipmentPage(rpc,ORG,EMP,"assets",null,50);
 assert.equal(p.total,1);
 assert.deepEqual(calls[0],["inventory_employee_equipment_page",{p_org:ORG,p_employee:EMP,p_section:"assets",p_after:null,p_limit:50}]);
 await assert.rejects(()=>loadEquipmentPage(rpc,ORG,EMP,"wrong",null,50),/Expediente inválido/);
 const denied=async()=>({data:null,error:{code:"42501"}});
 await assert.rejects(()=>loadEquipmentPage(denied,ORG,EMP,"assets"),/Solo la administración/);
});
test("dossier pages walk 120 assets in pages of 50",async()=>{
 const assets=Array.from({length:120},(_,i)=>asset(i+1));
 const rpc=dossierRpc({assets,documents:[doc(1,id(1))],incidents:[incident(1,id(1))]});
 const pages={assets:null,documents:null,incidents:null};
 for(const s of ["assets","documents","incidents"]){
  let after=null;const items=[];let total=0;
  do{const p=await loadEquipmentPage(rpc,ORG,EMP,s,after,50);items.push(...p.items);total=p.total;after=p.nextCursor;}
  while(after!==null);
  pages[s]={section:s,items,total,nextCursor:null};
 }
 assert.equal(pages.assets.items.length,120);assert.equal(pages.assets.total,120);
 assert.deepEqual(pages.assets.items.map(a=>a.tag),assets.map(a=>a.tag));
 const merged=mergeEquipmentPages(pages);
 assert.equal(buildChecklist("offboarding",merged.dossier).items.filter(i=>i.key.startsWith("return:")).length,120);
});
