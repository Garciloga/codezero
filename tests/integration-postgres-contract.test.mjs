import test from "node:test";
import assert from "node:assert/strict";
import { createPostgresIntegrationStore } from "../lib/integration-engine/postgres-store.mjs";

const w = { id:"wf1",tenantId:"org-a",enabled:true,trigger:{eventType:"sample.event"},
  action:{handler:"mock.record",configuration:{}},maxAttempts:3 };
const e = { id:"event1",tenantId:"org-a",type:"sample.event",payload:{ok:true} };

test("Postgres adapter refuses non-transactional DB connections",()=>{
  assert.throws(()=>createPostgresIntegrationStore({query:async()=>({rows:[]})}),{code:"INVALID_DB"});
});

test("ingest commits single transaction and uses placeholders, not tenant interpolation",async()=>{
 const statements=[];
 let transactionCalls=0,rowsInserted=0;
 const db={
  query:async(sql,params)=>{statements.push({sql,params});return{rows:[]}},
  transaction:async(callback)=>{
   transactionCalls++;
   const pending=[];
   const tx={query:async(sql,params)=>{
     pending.push({sql,params});
     if(sql.includes("SELECT count(")) return {rows:[{total:0}]};
     return {rows:[]};
   }};
   const result=await callback(tx);
   statements.push(...pending);
   rowsInserted+=pending.filter(x=>x.sql.includes("INSERT INTO")).length;
   return result;
  }
 };
 const store=createPostgresIntegrationStore(db);
 const result=await store.ingest(e,[w],100000,10,60000);
 assert.deepEqual(result,{accepted:true,runIds:["wf1:event1"]});
 assert.equal(transactionCalls,1);
 assert.equal(rowsInserted,2);
 assert.ok(statements.some(s=>s.sql.includes("pg_advisory_xact_lock")));
 assert.ok(statements.some(s=>s.sql.includes("INSERT INTO garciloga_integrations.events")));
 assert.ok(statements.some(s=>s.sql.includes("INSERT INTO garciloga_integrations.runs")));
 assert.ok(statements.every(s=>!s.sql.includes("org-a")));
 assert.equal(statements.some(s=>s.params?.includes("org-a")),true);
});

test("ingest duplicate is harmless, rate violation aborts before inserts",async()=>{
 let state="duplicate";
 const statements=[];
 const db={
  query:async()=>({rows:[]}),
  transaction:async(fn)=>fn({query:async(sql)=>{
    statements.push(sql);
    if(sql.includes("SELECT 1 FROM"))return {rows:state==="duplicate" ? [{one:1}] : []};
    if(sql.includes("SELECT count("))return {rows:[{total:100}]};
    return {rows:[]};
  }})
 };
 const store=createPostgresIntegrationStore(db);
 assert.equal((await store.ingest(e,[w],100000,10,60000)).accepted,false);
 assert.equal(statements.some(s=>s.includes("INSERT INTO")),false);
 state="rate";
 await assert.rejects(store.ingest(e,[w],100000,10,60000),{code:"RATE_LIMITED"});
 assert.equal(statements.some(s=>s.includes("INSERT INTO")),false);
});

test("hydration retains subsecond timestamps and worker lease fencing",async()=>{
 const now=100123;
 const row={id:"wf1:event1",tenant_id:"org-a",workflow_id:"wf1",
   event:e,action:w.action,max_attempts:3,attempts:1,status:"running",
   next_at:new Date(now),lease_until:new Date(now+1234),
   lease_id:"00000000-0000-4000-8000-000000000001",last_error:null,history:[{type:"started",at:now}]};
 const calls=[];
 const db={query:async(sql,params)=>{
   calls.push({sql,params});
   if(sql.includes("SELECT * FROM"))return{rows:[row]};
   if(sql.includes("RETURNING r.*"))return{rows:[row]};
   if(sql.includes("RETURNING id"))return{rows:[]};
   return{rows:[]};
 },transaction:async(fn)=>fn(db)};
 const store=createPostgresIntegrationStore(db);
 const runs=await store.listRuns("org-a");
 assert.equal(runs[0].nextAt,now);
 assert.equal(runs[0].leaseUntil,now+1234);
 const claimed=await store.claimDue("org-a",now,1,2000);
 assert.equal(claimed[0].leaseId,row.lease_id);
 assert.equal(await store.settle("org-a",row.id,row.lease_id,{ok:true},now),false);
 assert.ok(calls.some(c=>c.sql.includes("lease_until >")));
 assert.ok(calls.some(c=>c.sql.includes("FOR UPDATE SKIP LOCKED")));
});

test("dead-letter sweeper never scans or locks an unbounded tenant backlog",async()=>{
  const statements=[];
  const db={
    async query(sql,args){statements.push({sql,args});return {rows:[]};},
    async transaction(fn){return fn(this);},
  };
  const store=createPostgresIntegrationStore(db);
  await store.claimDue("tenant-a",200000,5,30000);
  const cleanup=statements.find(x=>x.sql.includes("WITH exhausted AS"));
  const claim=statements.find(x=>x.sql.includes("WITH due AS"));
  assert.ok(cleanup,"cleanup query missing");
  assert.ok(claim,"claim query missing");
  assert.ok(cleanup.sql.includes("FOR UPDATE SKIP LOCKED LIMIT 200"));
  assert.ok(claim.sql.includes("FOR UPDATE SKIP LOCKED LIMIT $3"));
  assert.ok(cleanup.sql.includes("tenant_id=$1"));
  assert.deepEqual(cleanup.args,["tenant-a",200000,new Date(200000).toISOString()]);
  assert.equal(statements.filter(x=>x.sql.includes("FOR UPDATE SKIP LOCKED")).length,2);
});

test("SQL just-in-time claim passes excluded run IDs as a bound text array",async()=>{
 const statements=[];
 const db={
  async query(sql,args){statements.push({sql,args});return {rows:[]}},
  async transaction(work){return work(this)},
 };
 const store=createPostgresIntegrationStore(db);
 await store.claimDue("org-a",100000,1,30000,["flow:e1","flow:e2"]);
 const due=statements.find(entry=>entry.sql.includes("WITH due AS"));
 assert.ok(due);
 assert.ok(due.sql.includes("AND NOT (id = ANY($6::text[]))"));
 assert.deepEqual(due.args,[ "org-a",new Date(100000).toISOString(),
  1,new Date(130000).toISOString(),100000,["flow:e1","flow:e2"] ]);
 assert.equal(due.sql.includes("flow:e1"),false);
 await assert.rejects(store.claimDue("org-a",100000,1,30000,
   Array(51).fill("flow:e1")),{code:"INVALID_INPUT"});
});
