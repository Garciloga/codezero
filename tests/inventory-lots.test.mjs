import test from "node:test";
import assert from "node:assert/strict";
import {toBaseUnits,fromBaseUnits,parseLots,suggestLot,lotProblem,createLotClient} from "../lib/inventory/lots.mjs";
const id=n=>`00000000-0000-4000-8000-${String(n).padStart(12,"0")}`;
const lot=(n,extra={})=>({id:id(n),lot_code:"L"+n,expires_on:"2030-01-01",expired:false,physical:10,reserved:0,available:10,...extra});
test("decimal units convert exactly without floats",()=>{
 assert.equal(toBaseUnits("1.25",3),1250);assert.equal(toBaseUnits("0,5",1),5);assert.equal(toBaseUnits("0.1",6),100000);assert.equal(toBaseUnits("3",0),3);
 assert.equal(fromBaseUnits(1250,3),"1.25");assert.equal(fromBaseUnits(5,3),"0.005");assert.equal(fromBaseUnits(7,0),"7");
});
test("conversion rejects excess decimals, zero, negatives and overflow",()=>{
 assert.throws(()=>toBaseUnits("1.5",0),/no admite decimales/);assert.throws(()=>toBaseUnits("1.2345",3),/Máximo 3/);
 assert.throws(()=>toBaseUnits("0",2),/mayor que cero/);assert.throws(()=>toBaseUnits("-1",0),/inválida/);
 assert.throws(()=>toBaseUnits("9007199254740993",0),/demasiado grande/);assert.throws(()=>toBaseUnits("1e3",0),/inválida/);
});
test("FEFO suggests first usable lot and never an expired one for sale",()=>{
 const lots=[lot(1,{expired:true}),lot(2,{available:0}),lot(3)];
 assert.equal(suggestLot(lots,"sale"),id(3));assert.equal(suggestLot(lots,"waste"),id(1));assert.equal(suggestLot(lots,"receive"),null);
});
test("expired lot and overdraw are flagged before sending",()=>{
 assert.match(lotProblem(lot(1,{expired:true}),"consume",1),/caducado/);assert.equal(lotProblem(lot(1,{expired:true}),"waste",1),null);
 assert.match(lotProblem(lot(1),"sale",11),/supera/);assert.equal(lotProblem(lot(1),"receive",11),null);
});
test("lot responses are validated strictly",()=>{
 assert.equal(parseLots([lot(1)]).length,1);
 assert.throws(()=>parseLots([lot(1),lot(1)]));assert.throws(()=>parseLots([lot(1,{available:-1})]));assert.throws(()=>parseLots({}));
});
test("lot client sends only allowed fields and maps server errors",async()=>{
 const calls=[];const rpc=async(n,a)=>{calls.push([n,a]);return a.p_fields?.lot_code==="DUP"?{data:null,error:{code:"23505"}}:{data:{ok:true,lot_id:id(9)},error:null}};
 const c=createLotClient(rpc,id(1));
 assert.deepEqual(await c.create(id(2),{product_id:id(3),lot_code:" A ",expires_on:""},id(4)),{ok:true,lotId:id(9)});
 assert.deepEqual(calls[0][1].p_fields,{product_id:id(3),lot_code:"A"});
 assert.match((await c.create(id(2),{product_id:id(3),lot_code:"DUP"},id(5))).message,/Ya existe/);
 assert.equal((await c.create(id(2),{product_id:id(3),lot_code:"X"},"bad")).ok,false);
});
