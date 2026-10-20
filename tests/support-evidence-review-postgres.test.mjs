import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const staff='00000000-0000-4000-8000-000000000001';
const other='00000000-0000-4000-8000-000000000002';
const key='00000000-0000-4000-8000-000000000040';
const path=other+'/00000000-0000-4000-8000-000000000003.webp';

test('support evidence review SQL: isolated PostgreSQL permissions and replay',{timeout:90000},async t=>{
 const db=new PGlite();
 const as=async(role,run)=>{
  await db.exec('begin;set local role '+role+';');
  try{const v=await run();await db.exec('commit');return v;}
  catch(e){await db.exec('rollback');throw e;}
 };
 const record=(actor,scan,request,kind,note)=>as('service_role',async()=>(await db.query(
  'select public.record_support_evidence_review($1,$2,$3,$4,$5) as id',
  [actor,scan,request,kind,note])).rows[0].id);
 try{
  await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth; create table auth.users(id uuid primary key);
    create table public.profiles(id uuid primary key,role text,status text);
    create table public.support_tickets(id bigint generated always as identity primary key,evidence_path text);
    create table public.support_evidence_upload_journal(
      scan_id bigint generated always as identity primary key,
      owner_id uuid not null references auth.users(id),
      evidence_id uuid not null, storage_path text not null, sha256 text not null,
      created_at timestamptz default now());
    insert into auth.users(id) values('${staff}'),('${other}');
    insert into public.profiles values('${staff}','owner','active'),('${other}','student','active');
    insert into public.support_evidence_upload_journal(owner_id,evidence_id,storage_path,sha256)
      values('${other}','00000000-0000-4000-8000-000000000003','${path}','${'a'.repeat(64)}');
    grant usage on schema public,auth to service_role,authenticated,anon;
    grant select on public.profiles, public.support_evidence_upload_journal,public.support_tickets to service_role;`);
  await db.exec(read('docs/operations/drafts/garciloga-support-evidence-review-events.DRAFT.sql'));
  await t.test('first manual observation inserts one event; same key replays exact ID',async()=>{
    const first=await record(staff,1,key,'unlinked_observed','');
    assert.equal(await record(staff,1,key,'unlinked_observed',''),first);
    assert.equal(Number((await db.query('select count(*) n from support_evidence_review_events')).rows[0].n),1);
  });
  await t.test('same request with different content conflicts and never inserts',async()=>{
    await assert.rejects(()=>record(staff,1,key,'needs_followup','Manual review needed'),/REVIEW_REQUEST_CONFLICT/);
  });
  await t.test('non-admin cannot invoke RPC and clients cannot query private ledger',async()=>{
    await assert.rejects(()=>record(other,1,'00000000-0000-4000-8000-000000000041','needs_followup','Need to investigate'),/FORBIDDEN/);
    for(const role of ['anon','authenticated']){
      await assert.rejects(()=>as(role,()=>db.query('select * from public.support_evidence_review_events')));
      await assert.rejects(()=>as(role,()=>db.query('select public.record_support_evidence_review($1,$2,$3,$4,$5)',
        [staff,1,key,'unlinked_observed',''])));
    }
  });
  await t.test('app role cannot update or delete audit entries',async()=>{
    await assert.rejects(()=>as('service_role',()=>db.query('update support_evidence_review_events set note=$1',['forged'])));
    await assert.rejects(()=>as('service_role',()=>db.query('delete from support_evidence_review_events')));
  });
  await t.test('linked-status observation cannot contradict current ticket references',async()=>{
    await db.query('insert into support_tickets(evidence_path) values($1)',[path]);
    await assert.rejects(()=>record(staff,1,'00000000-0000-4000-8000-000000000042','unlinked_observed',''),/REVIEW_REFERENCE_CHANGED/);
    const id=await record(staff,1,'00000000-0000-4000-8000-000000000043','linked_observed','');
    assert.ok(Number(id)>0);
  });
  await t.test('missing journal and short uncertain notes fail closed',async()=>{
    await assert.rejects(()=>record(staff,404,'00000000-0000-4000-8000-000000000044','linked_observed',''),/REVIEW_EVIDENCE_NOT_FOUND/);
    await assert.rejects(()=>record(staff,1,'00000000-0000-4000-8000-000000000045','dismissed','x'),/INVALID_REVIEW_NOTE/);
  });
 }finally{await db.close();}
});
