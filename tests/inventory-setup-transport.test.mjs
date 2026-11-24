import test from "node:test";
import {createInventorySetupTransport} from "../lib/inventory/setup-transport.mjs";
const id="12345678-1234-1234-1234-123456789abc";
function eq(a,b){if(a!==b)throw Error("expected "+b+" got "+a)}
async function fails(fn){let thrown=false;try{await fn()}catch{thrown=true}if(!thrown)throw Error("expected failure")}
test("bootstrap read carries scope and no location", async()=>{const t=createInventorySetupTransport(async(n,p)=>{eq(n,"inventory_setup_read");eq(p.p_org,id);eq(p.p_scope,"assets");eq(p.p_kind,"branches");return {data:[]}},id,"assets");eq((await t.read("branches")).items.length,0)});
test("template result reports inserted categories", async()=>{const t=createInventorySetupTransport(async(n,p)=>{eq(n,"inventory_setup");eq(p.p_request,id);return {data:{ok:true,event_id:id,inserted_categories:5}}},id,"assets");eq((await t.save("default_categories",{},id)).insertedCategories,5)});
test("invalid scope rejected", async()=>{await fails(()=>createInventorySetupTransport(()=>{} ,id,"invalid"))});
test("unauthorized save fails closed", async()=>{const t=createInventorySetupTransport(async()=>({error:{code:"42501",message:"private"}}),id,"operations");eq((await t.save("grant",{},id)).ok,false)});
test("unconfirmed server response rejected", async()=>{const t=createInventorySetupTransport(async()=>({data:{ok:true}}),id,"assets");eq((await t.save("category",{},id)).ok,false)});
test("invalid query never reaches backend", async()=>{let called=false;const t=createInventorySetupTransport(async()=>{called=true},id,"assets");await fails(()=>t.read("secrets"));eq(called,false)});
