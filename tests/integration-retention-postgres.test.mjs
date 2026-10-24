import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { createIntegrationRetention } from "../lib/integration-engine/retention.mjs";

const ddl=readFileSync(new URL("../lib/integration-engine/schema.sql",import.meta.url),"utf8");
const tenant="qa-retention-a",other="qa-retention-b";
const actor=id=>({tenantId:id,permissions:["integrations:maintenance"]});
const now=Date.UTC(2026,9,16);
const days=n=>new Date(now-n*86400000).toISOString();

test("real embedded PostgreSQL retention honors active FK references and tenant isolation",async()=>{
 const db=new PGlite();
 try{
  await db.exec(ddl);
  for(const id of [tenant,other]){
    await db.query(`INSERT INTO garciloga_integrations.workflows
      (tenant_id,id,event_type,enabled,body) VALUES ($1,'wf','qa.created',true,'{}'::jsonb)`,[id]);
  }
  for(const [t,id] of [[tenant,"done"],[tenant,"queued"],[tenant,"orphan"],[other,"other"]]){
    await db.query(`INSERT INTO garciloga_integrations.events
      (tenant_id,id,type,body,received_at) VALUES($1,$2,'qa.created','{}'::jsonb,$3)`,[t,id,days(240)]);
  }
  for(const [id,status] of [["wf:done","succeeded"],["wf:queued","queued"]]){
    await db.query(`INSERT INTO garciloga_integrations.runs
      (tenant_id,id,workflow_id,event_id,event,action,max_attempts,
       attempts,status,next_at,created_at)
      VALUES($1,$2,'wf',$3,'{}'::jsonb,'{}'::jsonb,3,0,$4,$5,$5)`,
      [tenant,id,id.slice(3),status,days(240)]);
  }
  const cleaner=createIntegrationRetention({db,clock:()=>now,
    authorize:async({actor,tenantId,permission})=>
      actor.tenantId===tenantId && actor.permissions.includes(permission)});
  const result=await cleaner.prune({tenantId:tenant,actor:actor(tenant),
    runRetentionDays:90,eventRetentionDays:180,batchSize:10});
  assert.equal(result.deletedRuns,1);
  assert.equal(result.deletedEvents,2);
  const aliveRuns=await db.query("SELECT id,status FROM garciloga_integrations.runs WHERE tenant_id=$1",[tenant]);
  const aliveEvents=await db.query("SELECT id FROM garciloga_integrations.events WHERE tenant_id=$1",[tenant]);
  assert.deepEqual(aliveRuns.rows.map(r=>r.id),["wf:queued"]);
  assert.deepEqual(aliveEvents.rows.map(r=>r.id),["queued"]);
  assert.equal((await db.query("SELECT count(*)::int n FROM garciloga_integrations.events WHERE tenant_id=$1",[other])).rows[0].n,1);
  await assert.rejects(cleaner.prune({tenantId:other,actor:actor(tenant)}),{code:"FORBIDDEN"});
 }finally{await db.close()}
});

test("real embedded PostgreSQL retention is bounded; at-least-once event dedup has expiry",async()=>{
 const db=new PGlite();
 try{
  await db.exec(ddl);
  for(let n=0;n<3;n++){
    await db.query(`INSERT INTO garciloga_integrations.events
      (tenant_id,id,type,body,received_at)
      VALUES($1,$2,'qa.created','{}'::jsonb,$3)`,[tenant,"orphan-"+n,days(240)]);
  }
  const cleaner=createIntegrationRetention({db,clock:()=>now,
    authorize:async()=>true});
  const one=await cleaner.prune({tenantId:tenant,actor:actor(tenant),batchSize:2});
  assert.equal(one.deletedEvents,2);
  assert.equal(one.mayHaveMore,true);
  const two=await cleaner.prune({tenantId:tenant,actor:actor(tenant),batchSize:2});
  assert.equal(two.deletedEvents,1);
  assert.equal(two.mayHaveMore,false);
  assert.equal((await db.query("SELECT count(*)::int n FROM garciloga_integrations.events WHERE tenant_id=$1",[tenant])).rows[0].n,0);
 }finally{await db.close()}
});
