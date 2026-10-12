/**
 * Garciloga 4.0 — disposable database RLS regression.
 *
 * Runs the exact review-only SQL as PGlite. Never contacts Supabase cloud,
 * never writes real user data, and never applies a migration to production.
 * It tests a SINGLE-LEARNER scenario, not future multiplayer access.
 */
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {PGlite} from "@electric-sql/pglite";

const sql=readFileSync(new URL("../docs/drafts/2026-10/garciloga4-simulation-event-store.DRAFT.sql",import.meta.url),"utf8");
const id=n=>"00000000-0000-4000-8000-"+String(n).padStart(12,"0");
const setup=async()=>{
 const db=new PGlite();
 await db.exec(`
  create role anon;
  create role authenticated;
  create role service_role bypassrls;
  create schema auth;
  create table auth.users(id uuid primary key);
  create function auth.uid() returns uuid language sql stable
    as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
  grant usage on schema auth to authenticated, service_role;
  grant execute on function auth.uid() to authenticated;
  create table public.organizations(id uuid primary key);
  grant usage on schema public to authenticated, service_role, anon;
 `);
 await db.exec(sql);
 for(const n of [1,2,3])await db.query("insert into auth.users values($1)",[id(n)]);
 for(const n of [10,20])await db.query("insert into public.organizations values($1)",[id(n)]);
 const run1=await db.query(`insert into public.garciloga4_simulation_runs
 (id,learner_id,organization_id,scenario_key,scenario_version)
 values($1,$2,$3,'faro_test',1)`,[id(11),id(1),id(10)]);
 const run2=await db.query(`insert into public.garciloga4_simulation_runs
 (id,learner_id,organization_id,scenario_key,scenario_version)
 values($1,$2,$3,'faro_test',1)`,[id(22),id(2),id(20)]);
 const justification="La decisión exige comprobar la evidencia, documentar los riesgos y coordinar el seguimiento antes de avanzar. Los resultados deben quedar trazables y ser revisados por otra persona autorizada.";
 for(const [run,learner,key] of [[11,1,111],[22,2,222]])await db.query(`
 insert into public.garciloga4_simulation_events
 (id,simulation_id,sequence,idempotency_key,stage_key,choice_key,actor_id,actor_role,justification,evidence,simulated_at)
 values ($1,$2,0,$3,'ONB-01','ONB-APPROVE',$4,'onboarding',$5,'["ticket_demo","acta_demo"]'::jsonb,now())
 `,[id(key),id(run),id(key+1),id(learner),justification]);
 return db;
};
const as=async(db,role,user,fn)=>{
 await db.exec("begin");
 try{
  await db.exec("set local role "+role);
  if(user)await db.query("select set_config('request.jwt.claim.sub',$1,true)",[id(user)]);
  const out=await fn();
  await db.exec("commit");
  return out;
 }catch(e){await db.exec("rollback");throw e;}
};
test("RLS: learners see only their own simulation and events, not other organization",async()=>{
 const db=await setup();
 try{
  const one=await as(db,"authenticated",1,()=>db.query("select learner_id from public.garciloga4_simulation_runs"));
  assert.deepEqual(one.rows.map(r=>r.learner_id),[id(1)]);
  const ev=await as(db,"authenticated",1,()=>db.query("select actor_id from public.garciloga4_simulation_events"));
  assert.deepEqual(ev.rows.map(r=>r.actor_id),[id(1)]);
  const two=await as(db,"authenticated",2,()=>db.query("select learner_id from public.garciloga4_simulation_runs"));
  assert.deepEqual(two.rows.map(r=>r.learner_id),[id(2)]);
  const outside=await as(db,"authenticated",3,()=>db.query("select id from public.garciloga4_simulation_events"));
  assert.equal(outside.rows.length,0);
  await assert.rejects(()=>as(db,"anon",null,()=>db.query("select * from public.garciloga4_simulation_runs")),/permission denied/i);
 }finally{await db.close();}
});
test("RLS: direct authenticated writes and impersonating another run are denied",async()=>{
 const db=await setup();
 try{
  for(const table of ["garciloga4_simulation_runs","garciloga4_simulation_events"]){
   const p=(await db.query("select has_table_privilege('authenticated',$1,'INSERT') as allow",[table.startsWith("g")?"public."+table:table])).rows[0];
   assert.equal(p.allow,false);
   const u=(await db.query("select has_table_privilege('authenticated',$1,'UPDATE') as allow",["public."+table])).rows[0];
   assert.equal(u.allow,false);
   const d=(await db.query("select has_table_privilege('authenticated',$1,'DELETE') as allow",["public."+table])).rows[0];
   assert.equal(d.allow,false);
  }
  await assert.rejects(()=>as(db,"authenticated",1,()=>db.query(
   "delete from public.garciloga4_simulation_events where simulation_id=$1",[id(22)])),/permission denied/i);
  await assert.rejects(()=>as(db,"authenticated",1,()=>db.query(
   "insert into public.garciloga4_simulation_runs(learner_id,scenario_key,scenario_version) values($1,'forge',1)",[id(2)])),/permission denied/i);
 }finally{await db.close();}
});
test("append-only DB: even privileged role cannot edit or delete prior evidence",async()=>{
 const db=await setup();
 try{
  await assert.rejects(()=>as(db,"service_role",1,()=>db.query(
   "update public.garciloga4_simulation_events set choice_key='ONB-RUSH' where id=$1",[id(111)])),/SIMULATION_EVENT_IMMUTABLE/);
  await assert.rejects(()=>as(db,"service_role",1,()=>db.query(
   "delete from public.garciloga4_simulation_events where id=$1",[id(111)])),/SIMULATION_EVENT_IMMUTABLE/);
  const proof=(await db.query("select choice_key from public.garciloga4_simulation_events where id=$1",[id(111)])).rows[0];
  assert.equal(proof.choice_key,"ONB-APPROVE");
 }finally{await db.close();}
});
test("database: duplicate sequence and identical idempotency key are rejected",async()=>{
 const db=await setup();
 try{
  const values=[id(113),id(11),id(114),id(1),
  "La evidencia proporciona trazabilidad a las decisiones y permite la revisión independiente de los controles operativos de la empresa ficticia. Documentamos responsable, alternativa, impacto y seguimiento."];
  const query=`insert into public.garciloga4_simulation_events
 (id,simulation_id,sequence,idempotency_key,stage_key,choice_key,actor_id,actor_role,justification,evidence,simulated_at)
 values($1,$2,0,$3,'ONB-01','ONB-RUSH',$4,'onboarding',$5,'["acta","registro"]'::jsonb,now())`;
  await assert.rejects(()=>db.query(query,values),/unique constraint/i);
  const dupeKey=`insert into public.garciloga4_simulation_events
 (id,simulation_id,sequence,idempotency_key,stage_key,choice_key,actor_id,actor_role,justification,evidence,simulated_at)
 values($1,$2,1,$3,'SUP-01','SUP-CLOSE',$4,'support',$5,'["acta","registro"]'::jsonb,now())`;
  await assert.rejects(()=>db.query(dupeKey,[id(115),id(11),id(112),id(1),values[4]]),/unique constraint/i);
 }finally{await db.close();}
});
