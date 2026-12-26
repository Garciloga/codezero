import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

// Uses only fictional identities and an embedded PostgreSQL engine. No remote writes.
const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const learner = "00000000-0000-4000-8000-000000000001";
const other = "00000000-0000-4000-8000-000000000002";
const owner = "00000000-0000-4000-8000-000000000003";

test("private evidence registry and cleanup races", { timeout: 90000 }, async (t) => {
  const db = new PGlite();
  async function as(role, actor, callback) {
    await db.exec("begin; set local role " + role + "; set local \"request.jwt.claim.sub\" = '" + actor + "';");
    try {
      const result = await callback();
      await db.exec("commit");
      return result;
    } catch (error) {
      await db.exec("rollback");
      throw error;
    }
  }
  const mutate = (actor, action, ticket, payload) =>
    as("service_role", actor, async () =>
      (await db.query("select public.mutate_support_ticket($1,$2,$3,$4) as id",
        [actor, action, ticket, payload])).rows[0].id
    );
  const count = async () => Number(
    (await db.query("select count(*) as n from public.support_tickets")).rows[0].n
  );
  try {
    await db.exec([
      "create role anon; create role authenticated; create role service_role bypassrls;",
      "create schema auth; create schema storage;",
      "create table auth.users(id uuid primary key);",
      "create function auth.uid() returns uuid language sql as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;",
      "create table public.profiles(id uuid primary key,role text,status text);",
      "create table public.admin_audit_log(actor_user_id uuid,action text,target_type text,target_id text,metadata jsonb);",
      "create table storage.buckets(id text primary key,name text not null,public boolean not null default false,file_size_limit bigint,allowed_mime_types text[]);",
      "grant usage on schema public,auth,storage to anon,authenticated,service_role;",
      "insert into auth.users(id) values ('" + learner + "'),('" + other + "'),('" + owner + "');",
      "insert into public.profiles(id,role,status) values ('" + learner + "','student','active'),('" + other + "','student','active'),('" + owner + "','owner','active');",
      "insert into storage.buckets(id,name,public) values('support-ticket-evidence','support-ticket-evidence',true);"
    ].join("\n"));
    await db.exec(read("supabase/migrations/040_add_support_system_s1.sql"));
    await db.exec("grant all on all tables in schema public to service_role;");
    await db.exec("grant all on all sequences in schema public to service_role;");
    await db.exec(read("supabase/migrations/20261007213241_support_atomic_workflow.sql"));
    await db.exec(read("supabase/migrations/20261007225000_support_backend_only_writes.sql"));
    await db.exec(read("supabase/migrations/20261015120000_support_ticket_module_evidence.sql"));


 await db.exec("alter table public.profiles add column deleted_at timestamptz;create table storage.objects(id uuid,bucket_id text,name text,updated_at timestamptz);");
 await db.exec(read('supabase/migrations/20261021121000_private_file_recovery.sql'));
 const register=async(evidence)=>as('service_role',learner,()=>db.query('select stage_private_ticket_evidence($1,$2,$3) path',[learner,evidence,'a'.repeat(64)]));
 await t.test('staged evidence links atomically and never becomes a cleanup candidate',async()=>{const evidence='00000000-0000-4000-8000-000000000011';await register(evidence);const id=await mutate(learner,'create',null,{subject:'Fixture',description:'Fictional incident only',affected_module:'android',evidence_id:evidence});assert.ok(id);await db.exec("update private_ticket_evidence_registry set created_at=now()-interval '3 days'");assert.equal((await db.query('select * from claim_abandoned_ticket_evidence()')).rows.length,0);assert.equal((await db.query('select state from private_ticket_evidence_registry')).rows[0].state,'linked');});
 await t.test('cleanup claim blocks a late ticket from attaching an about-to-be-deleted object',async()=>{const evidence='00000000-0000-4000-8000-000000000012';await register(evidence);await db.query("update private_ticket_evidence_registry set created_at=now()-interval '3 days' where evidence_id=$1",[evidence]);const row=(await db.query('select * from claim_abandoned_ticket_evidence()')).rows[0];assert.equal(row.state,'cleanup');await assert.rejects(()=>mutate(learner,'create',null,{subject:'Late fixture',description:'Fictional late incident',evidence_id:evidence}),/EVIDENCE_EXPIRED/);assert.equal(await count(),1);await db.query('select finish_abandoned_ticket_evidence($1,$2)',[row.storage_path,row.lease]);assert.equal((await db.query('select state from private_ticket_evidence_registry where evidence_id=$1',[evidence])).rows[0].state,'deleted');});
 await t.test('clients cannot inspect registry, manifests or invoke backup inventory',async()=>{for(const role of ['anon','authenticated']){await assert.rejects(()=>as(role,learner,()=>db.query('select * from private_ticket_evidence_registry')));await assert.rejects(()=>as(role,learner,()=>db.query('select * from private_file_recovery')));await assert.rejects(()=>as(role,learner,()=>db.query('select * from private_file_backup_candidates(20)')));}});
 await t.test('recovery bucket stays private and permits only bounded WebP',async()=>{const row=(await db.query("select * from storage.buckets where id='private-file-recovery'")).rows[0];assert.equal(row.public,false);assert.equal(row.file_size_limit,2097152);assert.deepEqual(row.allowed_mime_types,['image/webp']);});
 }finally{await db.close()}
});
