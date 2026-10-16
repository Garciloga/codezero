import test from "node:test";
import assert from "node:assert/strict";
import { verifyQaQueueLocking } from "../lib/integration-engine/qa-contention.mjs";

function fakePool({sameBackend=false,failSecondClaim=false}={}) {
  let holder=null;
  const trace=[];
  const make=(which,pid)=>({
    async query(sql,args=[]){
      trace.push({which,sql,args});
      if(sql.includes("pg_backend_pid"))return {rows:[{pid}]};
      if(sql.startsWith("SELECT id FROM garciloga_integrations.runs")){
        if(failSecondClaim && which==="b")return {rows:[{id:"flow:event"}]};
        if(holder!==null && holder!==which)return {rows:[]};
        holder=which;
        return {rows:[{id:"flow:event"}]};
      }
      if(sql==="ROLLBACK"){if(holder===which)holder=null;}
      return {rows:[]};
    },
    release(){trace.push({which,sql:"RELEASE"});},
  });
  const clients=[make("a",101),make("b",sameBackend?101:102)];
  let next=0;
  return {pool:{connect:async()=>clients[next++]},trace};
}
test("two live sessions prevent concurrent claim and release lock before retry",async()=>{
  const {pool,trace}=fakePool();
  const result=await verifyQaQueueLocking({pool,confirmQa:async()=>true});
  assert.equal(result.passed,true);
  assert.equal(result.competingClaimCount,0);
  assert.equal(result.afterReleaseCount,1);
  assert.equal(trace.filter(x=>x.sql==="RELEASE").length,2);
  assert.equal(trace.filter(x=>x.sql.includes("DELETE FROM")).length,3);
  assert.ok(trace.filter(x=>x.sql.startsWith("SELECT id FROM")).length===3);
  assert.ok(trace.filter(x=>x.args?.length).every(x=>x.args[0].startsWith("qa-front7-lock-")));
});
test("QA probe refuses to run on unapproved or shared connection",async()=>{
  const {pool,trace}=fakePool();
  await assert.rejects(verifyQaQueueLocking({pool,confirmQa:async()=>false}),{code:"QA_NOT_APPROVED"});
  assert.equal(trace.length,0);
  const dupe=fakePool({sameBackend:true});
  await assert.rejects(verifyQaQueueLocking({pool:dupe.pool,confirmQa:async()=>true}),{code:"INVALID_DB"});
});
test("probe rolls back and deletes fixtures even when second worker double-claims",async()=>{
  const {pool,trace}=fakePool({failSecondClaim:true});
  await assert.rejects(verifyQaQueueLocking({pool,confirmQa:async()=>true}),{code:"QA_ASSERTION_FAILED"});
  assert.equal(trace.filter(x=>x.sql.includes("DELETE FROM")).length,3);
  assert.equal(trace.filter(x=>x.sql==="RELEASE").length,2);
});
