import test from "node:test";
import assert from "node:assert/strict";
import { createEventContractRegistry } from "../lib/integration-engine/contracts.mjs";
import { createIntegrationEngine,createMemoryIntegrationStore } from "../lib/integration-engine/core.mjs";

const descriptor={type:"external.status",version:2,fields:{
  state:{type:"string",required:true,enum:["ready","failed"]},
  count:{type:"number",required:false},
}};
test("versioned registry rejects incompatible payloads and unknown versions",()=>{
 const registry=createEventContractRegistry([descriptor]);
 assert.equal(registry.validateEvent({type:"external.status",version:2,payload:{state:"ready"}}),true);
 assert.throws(()=>registry.validateEvent({type:"external.status",version:1,payload:{state:"ready"}}),{code:"UNKNOWN_EVENT_CONTRACT"});
 assert.throws(()=>registry.validateEvent({type:"external.status",version:2,payload:{state:"oops"}}),{code:"INVALID_EVENT_SCHEMA"});
 assert.throws(()=>registry.validateEvent({type:"external.status",version:2,payload:{state:"ready",token:"exposed"}}),{code:"INVALID_EVENT_SCHEMA"});
 assert.throws(()=>createEventContractRegistry([descriptor,descriptor]),{code:"DUPLICATE_CONTRACT"});
});
test("engine routes only matching versions using registered event contracts",async()=>{
 const store=createMemoryIntegrationStore();
 const calls=[];
 const registry=createEventContractRegistry([descriptor,{...descriptor,version:1}]);
 const engine=createIntegrationEngine({store,eventContracts:registry,
   handlers:{"mock.record":async ctx=>calls.push(ctx)},
   authorize:({actor,tenantId})=>actor.tenantId===tenantId});
 const actor={tenantId:"org-a"};
 await engine.upsertWorkflow({id:"wf1",tenantId:"org-a",enabled:true,
   trigger:{eventType:"external.status",version:2},conditions:[],
   action:{handler:"mock.record",configuration:{}},maxAttempts:2},actor);
 const older=await engine.publish({id:"e1",tenantId:"org-a",type:"external.status",version:1,payload:{state:"ready"}},actor);
 assert.deepEqual(older.runIds,[]);
 const newer=await engine.publish({id:"e2",tenantId:"org-a",type:"external.status",version:2,payload:{state:"ready"}},actor);
 assert.deepEqual(newer.runIds,["wf1:e2"]);
 assert.equal((await engine.listRuns("org-a",actor))[0].event.version,2);
});
