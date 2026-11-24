import test from "node:test";
import {createInventoryTransport} from "../lib/inventory/transport.mjs";
const id="12345678-1234-1234-1234-123456789abc";
function eq(a,b){if(a!==b)throw Error("expected "+b+" got "+a)}
test("stock command forwards request and organization", async()=>{let call;const t=createInventoryTransport(async(n,p)=>{call={n,p};return {data:{ok:true,event_id:id}}},id);eq((await t.submitCommand({kind:"stock",fields:{quantity:1}},id)).ok,true);eq(call.n,"inventory_submit");eq(call.p.p_request,id);eq(call.p.p_org,id)});
test("unavailable operations do not call API", async()=>{const t=createInventoryTransport(async()=>{throw Error("unexpected call")},id);eq((await t.submitCommand({kind:"purchase",fields:{}},id)).ok,false)});
test("missing acknowledgement fails closed", async()=>{const t=createInventoryTransport(async()=>({data:{ok:true}}),id);eq((await t.submitCommand({kind:"assign",fields:{}},id)).ok,false)});
test("access errors do not expose raw server message", async()=>{const t=createInventoryTransport(async()=>({error:{code:"42501",message:"internal"}}),id);eq((await t.submitCommand({kind:"stock",fields:{}},id)).message,"No tienes permiso para esta operación.")});
test("dashboard returns only server response", async()=>{const t=createInventoryTransport(async(n,p)=>{eq(n,"inventory_dashboard");eq(p.p_scope,"assets");return {data:[]}},id);eq((await t.loadDashboard("assets")).length,0)});
test("invalid request never reaches API", async()=>{const t=createInventoryTransport(async()=>{throw Error("unexpected call")},id);eq((await t.submitCommand({kind:"return",fields:{}},"bad")).ok,false)});
