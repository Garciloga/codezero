import test from "node:test";
import assert from "node:assert/strict";
import {parseLots,parseLotPage,createLotClient} from "../lib/inventory/lots.mjs";
const id=n=>`00000000-0000-4000-8000-${String(n).padStart(12,"0")}`;
const lot=(n,expires)=>({id:id(n),lot_code:"L"+String(n).padStart(4,"0"),expires_on:expires,expired:false,physical:10,reserved:0,available:10});
// FEFO-ordered corpus: expiry asc, then lot_code, then id.
function corpus(n){
 const out=[];
 for(let i=1;i<=n;i++)out.push(lot(i,`2030-01-${String(1+(i%28)).padStart(2,"0")}`));
 return out.sort((a,b)=>a.expires_on===b.expires_on?a.lot_code<b.lot_code?-1:1:a.expires_on<b.expires_on?-1:1);
}
function pageRpc(lots){
 return async(name,args)=>{
  assert.equal(name,"inventory_lot_page");
  const start=args.p_after===null?0:lots.findIndex(l=>l.id===args.p_after)+1;
  if(args.p_after!==null&&start===0)return {data:null,error:{code:"22023"}};
  const items=lots.slice(start,start+args.p_limit);
  return {data:{items,total:lots.length,next_cursor:lots.length>start+args.p_limit?items[items.length-1].id:null},error:null};
 };
}
test("lot page parses a valid FEFO page with total and cursor",()=>{
 const lots=corpus(120);
 const p=parseLotPage({items:lots.slice(0,50),total:120,next_cursor:lots[49].id},50);
 assert.equal(p.items.length,50);assert.equal(p.total,120);assert.equal(p.nextCursor,lots[49].id);
 const last=parseLotPage({items:lots.slice(100),total:120,next_cursor:null},50);
 assert.equal(last.items.length,20);assert.equal(last.nextCursor,null);
});
test("lot page rejects out-of-order lots, bad totals and bad cursors",()=>{
 const lots=corpus(10);
 assert.throws(()=>parseLotPage({items:[lots[1],lots[0]],total:10,next_cursor:null},50));
 assert.throws(()=>parseLotPage({items:lots.slice(0,5),total:4,next_cursor:null},50));
 assert.throws(()=>parseLotPage({items:lots.slice(0,5),total:10,next_cursor:"no-uuid"},50));
 assert.throws(()=>parseLotPage({items:lots.slice(0,5),total:10,next_cursor:null},4));
 assert.throws(()=>parseLotPage({items:[lots[0],lots[0]],total:10,next_cursor:null},50));
});
test("lot client reads pages through inventory_lot_page and maps errors",async()=>{
 const calls=[];const rpc=async(n,a)=>{calls.push([n,a]);return {data:{items:[lot(1,"2030-01-01")],total:1,next_cursor:null},error:null}};
 const c=createLotClient(rpc,id(1));
 const p=await c.readPage(id(2),"assets",id(3),{limit:50});
 assert.equal(p.total,1);assert.deepEqual(calls[0],[ "inventory_lot_page",{p_org:id(1),p_location:id(2),p_scope:"assets",p_product:id(3),p_after:null,p_limit:50}]);
 assert.equal((await c.readPage(id(2),"assets",id(3),{after:id(9),limit:50})).total,1);
 await assert.rejects(()=>c.readPage(id(2),"assets",id(3),{limit:0}),/Consulta de lotes inválida/);
 await assert.rejects(()=>c.readPage(id(2),"assets",id(3),{after:"x"}),/Consulta de lotes inválida/);
 const denied=createLotClient(async()=>({data:null,error:{code:"42501"}}),id(1));
 await assert.rejects(()=>denied.readPage(id(2),"assets",id(3)),/No tienes permiso/);
});
test("lot pages walk 250 lots without gaps or repeats",async()=>{
 const lots=corpus(250);const c=createLotClient(pageRpc(lots),id(1));
 const seen=[];let after=null,pages=0;
 do{const p=await c.readPage(id(2),"operations",id(3),{after,limit:50});seen.push(...p.items);assert.equal(p.total,250);after=p.nextCursor;pages++;}
 while(after!==null);
 assert.equal(pages,5);assert.equal(seen.length,250);
 assert.deepEqual(seen.map(l=>l.id),lots.map(l=>l.id));
});
test("legacy lot read still caps at 100 and is untouched",async()=>{
 const rpc=async(n)=>n==="inventory_lot_read"?{data:corpus(100),error:null}:{data:null,error:{code:"22023"}};
 const c=createLotClient(rpc,id(1));
 assert.equal((await c.read(id(2),"assets",id(3))).length,100);
 assert.equal(parseLots(corpus(3)).length,3);
});
