import test from "node:test";
import assert from "node:assert/strict";
import { createIntegrationRetention } from "../lib/integration-engine/retention.mjs";

const actor={tenantId:"tenant-a",permissions:["integrations:maintenance"]};
const clock=()=>Date.UTC(2026,9,16);
function fixture({rowsRuns=[],rowsEvents=[]}={}) {
 const queries=[];
 const db={
   async transaction(fn){
     queries.push({sql:"BEGIN"});
     const result=await fn({query:async(sql,args)=>{
       queries.push({sql,args});
       return {rows:sql.includes("DELETE FROM garciloga_integrations.runs")?rowsRuns:rowsEvents};
     }});
     queries.push({sql:"COMMIT"});
     return result;
   },
 };
 return {queries,db};
}
const make=(db,overrides={})=>createIntegrationRetention({db,clock,
  authorize:async({actor,tenantId,permission})=>actor.tenantId===tenantId&&
    permission==="integrations:maintenance"&&actor.permissions.includes(permission),
  ...overrides,
});
test("retention purges only final runs and events without remaining references",async()=>{
 const {db,queries}=fixture({rowsRuns:[{id:"r1"}],rowsEvents:[{id:"e1"}]});
 const result=await make(db).prune({tenantId:"tenant-a",actor,runRetentionDays:30,eventRetentionDays:60,batchSize:25});
 assert.deepEqual(result,{tenantId:"tenant-a",deletedRuns:1,deletedEvents:1,mayHaveMore:false});
 assert.deepEqual(queries.map(q=>q.sql==="BEGIN"?"BEGIN":q.sql==="COMMIT"?"COMMIT":"DELETE"),["BEGIN","DELETE","DELETE","COMMIT"]);
 assert.ok(queries[1].sql.includes("status IN ('succeeded','dead')"));
 assert.ok(queries[1].sql.includes("FOR UPDATE SKIP LOCKED LIMIT $3"));
 assert.ok(queries[2].sql.includes("NOT EXISTS"));
 assert.ok(queries[2].sql.includes("FOR UPDATE OF e SKIP LOCKED LIMIT $3"));
 assert.ok(queries.slice(1,3).every(q=>q.args[0]==="tenant-a"&&q.args[2]===25));
 assert.ok(queries.every(q=>!q.sql.includes("tenant-a")));
});
test("retention rejects unauthorized tenant and short dedup windows before SQL",async()=>{
 const {db,queries}=fixture();
 const engine=make(db);
 await assert.rejects(engine.prune({tenantId:"tenant-b",actor}),{code:"FORBIDDEN"});
 await assert.rejects(engine.prune({tenantId:"tenant-a",actor,runRetentionDays:31,eventRetentionDays:30}),{code:"INVALID_INPUT"});
 await assert.rejects(engine.prune({tenantId:"tenant-a",actor,runRetentionDays:1}),{code:"INVALID_INPUT"});
 await assert.rejects(engine.prune({tenantId:"tenant-a",actor,batchSize:501}),{code:"INVALID_INPUT"});
 assert.equal(queries.length,0);
});
test("retention caps batches and ignores telemetry failures after commit",async()=>{
 const {db}=fixture({rowsRuns:[{id:"r1"},{id:"r2"}],rowsEvents:[]});
 const retention=make(db,{reportMetric:()=>{throw Error("metrics unavailable")}});
 const result=await retention.prune({tenantId:"tenant-a",actor,batchSize:2});
 assert.equal(result.deletedRuns,2);
 assert.equal(result.mayHaveMore,true);
});
test("retention requires database transaction and explicit policy authorizer",()=>{
 assert.throws(()=>createIntegrationRetention({db:{query:async()=>{}},authorize:async()=>true}),{code:"INVALID_CONFIG"});
});
