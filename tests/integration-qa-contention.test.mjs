import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { verifyQaQueueLocking } from "../lib/integration-engine/qa-contention.mjs";

function fakePool({sameBackend=false,failSecondClaim=false}={}) {
  let holder=null;
  const trace=[];
  const make=(which,pid)=>({
    async query(sql,args=[]){
      trace.push({which,sql,args});
      if(sql.includes("pg_backend_pid"))return {rows:[{pid}]};
      if(sql.startsWith("WITH due AS")){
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
  assert.ok(trace.filter(x=>x.sql.startsWith("WITH due AS")).length===3);
  assert.ok(trace.filter(x=>x.args?.length && x.sql.includes("garciloga_integrations"))
    .every(x=>x.args[0].startsWith("qa-front7-lock-")));
  const claims=trace.filter(x=>x.sql.startsWith("WITH due AS"));
  assert.equal(claims.length,3);
  assert.ok(claims.every(x=>x.args.length===6));
  assert.ok(claims.every(x=>Array.isArray(x.args[5])&&x.args[5].length===0));
  assert.ok(claims.every(x=>x.sql.includes("FOR UPDATE SKIP LOCKED")));
  assert.ok(claims.every(x=>x.sql.includes("UPDATE garciloga_integrations.runs AS r")));
  assert.equal(trace.filter(x=>x.sql.startsWith("SELECT set_config(")).length,2);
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

test("two-session probe cannot drift from production Postgres row-claim SQL",()=>{
  const production=readFileSync(
    new URL("../lib/integration-engine/postgres-store.mjs",import.meta.url),"utf8");
  const probe=readFileSync(
    new URL("../lib/integration-engine/qa-contention.mjs",import.meta.url),"utf8");
  const productionSql=production.match(/`WITH due AS \\(([\\s\\S]*?)`/);
  const probeSql=probe.match(/const claimSql=`(WITH due AS \\([\\s\\S]*?)`;/);
  assert.ok(productionSql,"production claim statement missing");
  assert.ok(probeSql,"probe claim statement missing");
  const normalize=(source)=>source
    .replaceAll("${SCHEMA}","garciloga_integrations")
    .replace(/RETURNING r\\.\\*/g,"RETURNING r.id")
    .replace(/\\s+/g," ").trim();
  assert.equal(normalize("WITH due AS ("+productionSql[1]),
    normalize(probeSql[1]));
});
