import test from "node:test";
import { replayStock, replayAsset, recommendReplenishment } from "../lib/inventory/domain.mjs";

function s(id,kind,quantity,extra={}){return {tenant:"t",id,kind,quantity,sku:"sku",location:"A",lot:null,actor:"u",reason:"test",at:"2026-11-24T12:00:00Z",...extra}}

function a(id,kind,extra={}){return {tenant:"t",asset:"a",id,kind,location:"A",actor:"u",reason:"test",at:"2026-11-24T12:00:00Z",...extra}}

function p(extra={}){return {available:20,inbound:0,leadDays:3,safetyStock:10,targetStock:65,packSize:12,minimumOrder:12,observedDays:10,demandUnits:100,...extra}}

function eq(actual,expected){if(actual!==expected)throw new Error("expected "+expected+" got "+actual)}

function throws(fn,message){try{fn()}catch(e){if(String(e.message).includes(message))return;throw e}throw new Error("expected error: "+message)}

test("stock receipt, sale and reservation", ()=>{const r=replayStock("t",[s("1","receive",100),s("2","sale",30),s("3","reserve",10,{reservation:"r"})]);eq(r.balances[0].physical,70);eq(r.balances[0].available,60)});
test("stock prevents overselling reserved units", ()=>throws(()=>replayStock("t",[s("1","receive",10),s("2","reserve",8,{reservation:"r"}),s("3","sale",3)]),"insufficient"));
test("reservation fulfillment and release", ()=>{const r=replayStock("t",[s("1","receive",100),s("2","reserve",30,{reservation:"r"}),s("3","fulfill",12,{reservation:"r"}),s("4","release",18,{reservation:"r"})]);eq(r.balances[0].physical,88);eq(r.balances[0].available,88)});
test("reservation scope cannot cross lots", ()=>throws(()=>replayStock("t",[s("1","receive",10),s("2","reserve",2,{reservation:"r"}),s("3","release",1,{reservation:"r",lot:"other"})]),"invalid reservation"));
test("partial transfer preserves stock in transit", ()=>{const r=replayStock("t",[s("1","receive",100),s("2","dispatch",20,{transfer:"x",destination:"B"}),s("3","transfer_receive",7,{transfer:"x",location:"B"})]);eq(r.balances[0].physical,80);eq(r.balances[1].physical,7);eq(r.transfers[0].remaining,13)});
test("transfer receipt cannot exceed dispatch", ()=>throws(()=>replayStock("t",[s("1","receive",10),s("2","dispatch",5,{transfer:"x",destination:"B"}),s("3","transfer_receive",6,{transfer:"x",location:"B"})]),"invalid transfer receipt"));
test("transfer receipt cannot change SKU", ()=>throws(()=>replayStock("t",[s("1","receive",10),s("2","dispatch",5,{transfer:"x",destination:"B"}),s("3","transfer_receive",2,{transfer:"x",location:"B",sku:"other"})]),"invalid transfer receipt"));
test("stock retry is idempotent", ()=>{const e=s("1","receive",10);const r=replayStock("t",[e,{...e}]);eq(r.balances[0].physical,10);eq(r.eventCount,1)});
test("conflicting retry is rejected", ()=>throws(()=>replayStock("t",[s("1","receive",10),s("1","receive",11)]),"idempotency conflict"));
test("cross-tenant stock event denied", ()=>throws(()=>replayStock("t",[s("1","receive",10,{tenant:"other"})]),"tenant mismatch"));
test("fractional quantities require exact base-unit conversion", ()=>throws(()=>replayStock("t",[s("1","receive",1.1)]),"invalid quantity"));
test("asset custody and return condition", ()=>{const r=replayAsset("t","a",[a("1","register"),a("2","assign",{expectedVersion:1,custodian:"e"}),a("3","return",{expectedVersion:2,custodian:"e",condition:"damaged"})]);eq(r.status,"stored");eq(r.custodian,null);eq(r.condition,"damaged")});
test("double asset custody denied", ()=>throws(()=>replayAsset("t","a",[a("1","register"),a("2","assign",{expectedVersion:1,custodian:"e"}),a("3","assign",{expectedVersion:2,custodian:"f"})]),"not assignable"));
test("asset optimistic version rejects stale action", ()=>throws(()=>replayAsset("t","a",[a("1","register"),a("2","assign",{expectedVersion:0,custodian:"e"})]),"stale"));
test("asset cannot be retired while assigned", ()=>throws(()=>replayAsset("t","a",[a("1","register"),a("2","assign",{expectedVersion:1,custodian:"e"}),a("3","retire",{expectedVersion:2,approval:"p"})]),"return before retirement"));
test("asset cross-tenant rejected", ()=>throws(()=>replayAsset("t","a",[a("1","register",{tenant:"other"})]),"tenant mismatch"));
test("loan requires future deadline", ()=>throws(()=>replayAsset("t","a",[a("1","register"),a("2","loan",{expectedVersion:1,custodian:"e",due:"2020-01-01"})]),"invalid loan deadline"));
test("replenishment considers inbound and packaging", ()=>{const r=recommendReplenishment(p({available:20,inbound:10}));eq(r.position,30);eq(r.reorderPoint,40);eq(r.suggestedQuantity,36)});
test("no invented demand with missing history", ()=>{const r=recommendReplenishment(p({observedDays:0,demandUnits:0}));eq(r.status,"insufficient_history");eq(r.suggestedQuantity,null)});
test("confirmed inbound avoids unnecessary purchase", ()=>eq(recommendReplenishment(p({available:20,inbound:40})).suggestedQuantity,0));
