import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';

const read=(p)=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const actor='00000000-0000-4000-8000-000000000001';
const other='00000000-0000-4000-8000-000000000002';
const image='00000000-0000-4000-8000-000000000055';
const sha='a'.repeat(64);
const path=actor+'/'+image+'.webp';

test('evidence journal: disposable PostgreSQL replay, RLS and denial cases',{timeout:90000},async t=>{
 const db=new PGlite();
 const as=async(role,who,fn)=>{
   await db.exec('begin;set local role '+role+';');
   await db.query("select set_config('request.jwt.claim.sub',$1,true)",[who??'']);
   try{const result=await fn();await db.exec('commit');return result;}
   catch(e){await db.exec('rollback');throw e;}
 };
 const register=(who,id,hash=sha)=>as('service_role',who,async()=>
   (await db.query('select public.register_support_evidence_upload($1,$2,$3) as path',
     [who,id,hash])).rows[0].path);
 const count=async()=>Number((await db.query(
   'select count(*) n from public.support_evidence_upload_journal')).rows[0].n);
 try{
   await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;
    create schema auth;create schema storage;
    create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql as $$
      select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    create table public.profiles(id uuid primary key,role text,status text);
    create table public.admin_audit_log(actor_user_id uuid,action text,target_type text,target_id text,metadata jsonb);
    create table storage.buckets(id text primary key,name text not null,
      public boolean not null default false,file_size_limit bigint,allowed_mime_types text[]);
    grant usage on schema public,auth,storage to anon,authenticated,service_role;
    insert into auth.users(id) values('${actor}'),('${other}');
    insert into public.profiles(id,role,status) values
      ('${actor}','student','active'),('${other}','student','active');
    insert into storage.buckets(id,name,public) values
      ('support-ticket-evidence','support-ticket-evidence',true);`);
   await db.exec(read('supabase/migrations/040_add_support_system_s1.sql'));
   await db.exec('grant all on all tables in schema public to service_role;grant all on all sequences in schema public to service_role;');
   await db.exec(read('supabase/migrations/20261007213241_support_atomic_workflow.sql'));
   await db.exec(read('supabase/migrations/20261007225000_support_backend_only_writes.sql'));
   await db.exec(read('supabase/migrations/20261015120000_support_ticket_module_evidence.sql'));
   await db.exec(read('docs/operations/drafts/garciloga-support-evidence-journal.DRAFT.sql'));

   await t.test('register exact owner-scoped path and replay without duplicate',async()=>{
     assert.equal(await register(actor,image),path);
     assert.equal(await register(actor,image),path);
     assert.equal(await count(),1);
     const saved=(await db.query('select owner_id,evidence_id,storage_path,sha256 from support_evidence_upload_journal')).rows[0];
     assert.equal(saved.owner_id,actor);assert.equal(saved.evidence_id,image);
     assert.equal(saved.storage_path,path);assert.equal(saved.sha256,sha);
   });
   await t.test('same ID with different digest cannot overwrite a journal entry',async()=>{
     await assert.rejects(()=>register(actor,image,'b'.repeat(64)),/EVIDENCE_REGISTRATION_CONFLICT/);
     assert.equal(await count(),1);
   });
   await t.test('forged paths and invalid digest fail without partial insertion',async()=>{
     const id='00000000-0000-4000-8000-000000000077';
     await assert.rejects(()=>register(actor,id,'BAD'),/INVALID_EVIDENCE_REGISTRATION/);
     await assert.rejects(()=>as('service_role',actor,()=>db.query(
       'insert into support_evidence_upload_journal(owner_id,evidence_id,storage_path,sha256) values($1,$2,$3,$4)',
       [actor,id,other+'/'+id+'.webp',sha])));
     assert.equal(await count(),1);
   });
   await t.test('suspended actor cannot register even an existing image',async()=>{
     await db.query('update profiles set status=$1 where id=$2',['suspended',actor]);
     await assert.rejects(()=>register(actor,image),/FORBIDDEN/);
     await db.query('update profiles set status=$1 where id=$2',['active',actor]);
     assert.equal(await count(),1);
   });
   await t.test('anonymous and authenticated clients cannot call RPC or read journal',async()=>{
     for(const role of ['authenticated','anon']){
       await assert.rejects(()=>as(role,actor,()=>db.query(
         'select public.register_support_evidence_upload($1,$2,$3)',[actor,image,sha])));
       await assert.rejects(()=>as(role,actor,()=>db.query(
         'select * from public.support_evidence_upload_journal')));
     }
   });
   await t.test('another actor does not replace the first owner record',async()=>{
     assert.equal(await register(other,image),other+'/'+image+'.webp');
     assert.equal(await count(),2);
     assert.equal(await register(actor,image),path);
   });
 }finally{await db.close();}
});
