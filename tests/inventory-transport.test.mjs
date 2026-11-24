import test from "node:test";
import {createInventoryTransport} from "../lib/inventory/transport.mjs";
const id="12345678-1234-1234-1234-123456789abc";
function eq(a,b){if(a!==b)throw Error("expected "+b+" got "+a)}
test("stock command forwards request and organization", async()=>{let call;const t=createInventoryTransport(async(n,p)=>{call={n,p};return {data:{ok:true,event_id:id}}},id);eq((await t.submitCommand({kind:"stock",fields:{quantity:1}},id)).ok,true);eq(call.n,"inventory_submit");eq(call.p.p_request,id);eq(call.p.p_org,id)});
test("unavailable operations do not call API", async()=>{const t=createInventoryTransport(async()=>{throw Error("unexpected call")},id);eq((await t.submitCommand({kind:"unsupported",fields:{}},id)).ok,false)});
test("missing acknowledgement fails closed", async()=>{const t=createInventoryTransport(async()=>({data:{ok:true}}),id);eq((await t.submitCommand({kind:"assign",fields:{}},id)).ok,false)});
test("access errors do not expose raw server message", async()=>{const t=createInventoryTransport(async()=>({error:{code:"42501",message:"internal"}}),id);eq((await t.submitCommand({kind:"stock",fields:{}},id)).message,"No tienes permiso para esta operación.")});
test("dashboard returns only server response", async()=>{const t=createInventoryTransport(async(n,p)=>{eq(n,"inventory_dashboard");eq(p.p_scope,"assets");return {data:[]}},id);eq((await t.loadDashboard("assets")).length,0)});
test("invalid request never reaches API", async()=>{const t=createInventoryTransport(async()=>{throw Error("unexpected call")},id);eq((await t.submitCommand({kind:"return",fields:{}},"bad")).ok,false)});

async function fails(fn){let thrown=false;try{await fn()}catch{thrown=true}if(!thrown)throw Error("expected failure")}
test("purchase returns order and line identifiers", async()=>{const t=createInventoryTransport(async(n,p)=>{eq(n,"inventory_submit");eq(p.p_kind,"purchase");return {data:{ok:true,event_id:id,order_id:id,line_id:id}}},id);eq((await t.submitCommand({kind:"purchase",fields:{}},id)).lineId,id)});
test("purchase requires order acknowledgement", async()=>{const t=createInventoryTransport(async()=>({data:{ok:true,event_id:id}}),id);eq((await t.submitCommand({kind:"purchase",fields:{}},id)).ok,false)});
test("lookup uses authorized scope and cursor", async()=>{const t=createInventoryTransport(async(n,p)=>{eq(n,"inventory_lookup");eq(p.p_org,id);eq(p.p_location,id);eq(p.p_scope,"operations");eq(p.p_kind,"product");return {data:[{id,label:"Paper",details:{}}]}},id);const r=await t.lookup(id,"operations","product",{limit:1});eq(r.items[0].value,id);eq(r.nextCursor,id)});
test("invalid lookup fails closed", async()=>{let called=false;const t=createInventoryTransport(async()=>{called=true},id);await fails(()=>t.lookup("bad","operations","product"));eq(called,false)});
test("lookup failure does not return fictional data", async()=>{const t=createInventoryTransport(async()=>({error:{code:"42501"}}),id);await fails(()=>t.lookup(id,"operations","product"))});
