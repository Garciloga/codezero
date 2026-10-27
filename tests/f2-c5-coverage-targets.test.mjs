import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {loadTs} from './helpers/load-typescript.mjs';

const leader='11111111-1111-4111-8111-111111111111',a='22222222-2222-4222-8222-222222222222',b='33333333-3333-4333-8333-333333333333';
const c='44444444-4444-4444-8444-444444444444',org='55555555-5555-4555-8555-555555555555',other='66666666-6666-4666-8666-666666666666';
const sql=await readFile(new URL('../supabase/local_qa_drafts/training_coverage_targets.DRAFT.sql',import.meta.url),'utf8');
// Local PGlite; validates SQL semantics, not the remote project or real Auth.
async function fixture(){
 const db=new PGlite();
 await db.exec(`create role anon;create role authenticated;create schema auth;create schema codezero_private;
  create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
  grant usage on schema auth to authenticated;
  create table public.profiles(id uuid primary key,status text not null);
  create table public.organizations(id uuid primary key,active boolean not null);
  create table public.organization_memberships(organization_id uuid,user_id uuid,active boolean,primary key(organization_id,user_id));
  create table codezero_private.organization_access(organization_id uuid,viewer_id uuid,target_id uuid,can_manage boolean);
  -- Same predicate as training_history_read, to check parity.
  create table public.learning_evidence_history(id text primary key,user_id uuid,organization_id uuid);
  alter table public.learning_evidence_history enable row level security;
  grant select on public.learning_evidence_history to authenticated;grant usage on schema codezero_private to authenticated;grant select on codezero_private.organization_access to authenticated;
  create policy training_history_read on public.learning_evidence_history for select to authenticated using(user_id=(select auth.uid()) or exists(select 1 from codezero_private.organization_access x where x.organization_id=learning_evidence_history.organization_id and x.target_id=user_id and x.viewer_id=(select auth.uid())));
  insert into public.profiles values('${leader}','active'),('${a}','active'),('${b}','active'),('${c}','active');
  insert into public.organizations values('${org}',true),('${other}',true);
  insert into public.organization_memberships values('${org}','${leader}',true),('${org}','${a}',true),('${org}','${b}',true),('${org}','${c}',true),('${other}','${leader}',true),('${other}','${c}',true);
  insert into codezero_private.organization_access values('${org}','${leader}','${leader}',true),('${org}','${leader}','${a}',true),('${org}','${leader}','${b}',false),('${other}','${leader}','${c}',true);
  insert into public.learning_evidence_history values('ea','${a}','${org}'),('eb','${b}','${org}'),('ec','${c}','${org}'),('ec2','${c}','${other}');`);
 await db.exec(sql);
 const as=async(user,q)=>{await db.exec(`reset role;select set_config('request.jwt.claim.sub','${user??''}',false);set role authenticated`);try{return (await db.query(q)).rows;}finally{await db.exec('reset role');}};
 const targets=async(user,o=org)=>(await as(user,`select t from public.training_coverage_targets('${o}') t`)).map(r=>r.t);
 return {db,as,targets};
}

test('C5 targets equal exactly the people whose history the viewer can read in that organization',async()=>{
 const f=await fixture();try{
  const ids=await f.targets(leader);assert.deepEqual(ids,[leader,a,b].sort());
  const readable=new Set((await f.as(leader,`select user_id from public.learning_evidence_history where organization_id='${org}'`)).map(r=>r.user_id));
  assert.deepEqual([...readable].sort(),[a,b],'parity with training_history_read (leader has no own rows)');
  assert.ok(ids.filter(id=>id!==leader).every(id=>readable.has(id)));assert.ok(!ids.includes(c),'access in another organization does not leak');
  assert.deepEqual(await f.targets(leader,other),[c]);
 }finally{await f.db.close();}
});
test('C5 members without access rows, other tenants and anonymous callers get nothing',async()=>{
 const f=await fixture();try{
  assert.deepEqual(await f.targets(a),[]);assert.deepEqual(await f.targets(null),[]);
  assert.deepEqual(await f.targets(c),[]);
 }finally{await f.db.close();}
});
test('C5 inactive viewer, inactive target, inactive organization or inactive profile shrink or empty the set',async()=>{
 const f=await fixture();try{
  await f.db.exec(`update public.organization_memberships set active=false where user_id='${a}' and organization_id='${org}'`);
  assert.deepEqual(await f.targets(leader),[leader,b].sort(),'withdrawn target excluded');
  await f.db.exec(`update public.profiles set status='inactive' where id='${leader}'`);assert.deepEqual(await f.targets(leader),[]);
  await f.db.exec(`update public.profiles set status='active' where id='${leader}';update public.organizations set active=false where id='${org}'`);
  assert.deepEqual(await f.targets(leader),[]);
  await f.db.exec(`update public.organizations set active=true where id='${org}';update public.organization_memberships set active=false where user_id='${leader}' and organization_id='${org}'`);
  assert.deepEqual(await f.targets(leader),[]);
 }finally{await f.db.close();}
});
test('C5 server reader is off by default',()=>{
 const {teamCoverageEnabled}=loadTs('lib/competency-coverage-server.ts');
 assert.equal(teamCoverageEnabled({}),false);assert.equal(teamCoverageEnabled({GARCILOGA_TEAM_COVERAGE:'1'}),true);
});
