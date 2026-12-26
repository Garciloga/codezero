import test from "node:test";
import {createInventoryFlowTransport} from "../lib/inventory/flow-transport.mjs";
const id="12345678-1234-1234-1234-123456789abc";
function eq(a,b){if(a!==b)throw Error("expected "+b+" got "+a)}
async function fails(fn){let thrown=false;try{await fn()}catch{thrown=true}if(!thrown)throw Error("expected failure")}
test("transfer queue carries scope", async()=>{const t=createInventoryFlowTransport(async(n,p)=>{eq(n,"inventory_flow_read");eq(p.p_org,id);eq(p.p_location,id);eq(p.p_scope,"operations");return {data:[{id,status:"partial"}]}},id);eq((await t.read(id,"operations","transfers",{limit:1})).nextCursor,id)});
test("blind count returns reference without expected balance", async()=>{const t=createInventoryFlowTransport(async(n,p)=>{eq(n,"inventory_submit");eq(p.p_kind,"count_open");return {data:{ok:true,reference_id:id}}},id);eq((await t.submit("count_open",{},id)).referenceId,id)});
test("stale count rejects confirmation", async()=>{const t=createInventoryFlowTransport(async()=>({error:{code:"23514"}}),id);eq((await t.submit("count_approve",{},id)).ok,false)});
test("unsupported queue fails closed", async()=>{let called=false;const t=createInventoryFlowTransport(async()=>{called=true},id);await fails(()=>t.read(id,"assets","all"));eq(called,false)});
test("unconfirmed mutation fails closed", async()=>{const t=createInventoryFlowTransport(async()=>({data:{ok:true}}),id);eq((await t.submit("dispatch",{},id)).ok,false)});
