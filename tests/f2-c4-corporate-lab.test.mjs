import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {LAB_CASE_TEMPLATES} from '../lib/corporate-lab.ts';
import {proposeLabAssignment,decideLabProposal,openLabRun,recordLabReview,recordLabSharedOutcome,corporateLabEnabled} from '../lib/corporate-lab-store.ts';

const U=n=>`${n}${n}${n}${n}${n}${n}${n}${n}-${n}${n}${n}${n}-4${n}${n}${n}-8${n}${n}${n}-${String(n).repeat(12)}`;
const admin=U(1),mgr=U(2),ana=U(3),beto=U(4),peer=U(5),outsider=U(6),org=U(7),other=U(8);
const id=n=>`cccccccc-cccc-4ccc-8ccc-${String(n).padStart(12,'0')}`;
const T={templateKey:'cs-am-renewal-adoption',templateVersion:1};
const sql=await readFile(new URL('../supabase/local_qa_drafts/corporate_lab.DRAFT.sql',import.meta.url),'utf8');
// Local PGlite with the real DRAFT; validates SQL/RLS semantics, not the remote project.
async function fixture(){
 const db=new PGlite();
 await db.exec(`create role anon;create role authenticated;create schema auth;create schema codezero_private;
  create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
  grant usage on schema auth to authenticated;
  create table public.profiles(id uuid primary key,status text not null);
  create table public.organizations(id uuid primary key,active boolean not null);
  create table public.organization_memberships(organization_id uuid,user_id uuid,active boolean,role text,primary key(organization_id,user_id));
  create table codezero_private.organization_access(organization_id uuid,viewer_id uuid,target_id uuid,can_manage boolean);
  insert into public.profiles select x,'active' from unnest(array['${admin}','${mgr}','${ana}','${beto}','${peer}','${outsider}']::uuid[]) x;
  insert into public.organizations values('${org}',true),('${other}',true);
  insert into public.organization_memberships values('${org}','${admin}',true,'admin'),('${org}','${mgr}',true,'manager'),('${org}','${ana}',true,'learner'),
   ('${org}','${beto}',true,'learner'),('${org}','${peer}',true,'learner'),('${other}','${outsider}',true,'admin'),('${other}','${ana}',true,'learner');
  insert into codezero_private.organization_access values
   ('${org}','${admin}','${mgr}',true),('${org}','${admin}','${ana}',true),('${org}','${admin}','${beto}',true),('${org}','${admin}','${peer}',true),
   ('${org}','${mgr}','${ana}',false),('${org}','${mgr}','${beto}',false),('${org}','${peer}','${ana}',false),
   ('${org}','${ana}','${ana}',false),('${other}','${outsider}','${ana}',true);`);
 await db.exec(sql);
 const as=async(user,q,p=[])=>{await db.exec(`reset role;select set_config('request.jwt.claim.sub','${user??''}',false);set role authenticated`);try{return (await db.query(q,p)).rows;}finally{await db.exec('reset role');}};
 const client=user=>({rpc:async(name,args)=>{const keys=Object.keys(args);
  try{const rows=await as(user,`select public.${name}(${keys.map((_,i)=>'$'+(i+1)).join(',')}) r`,keys.map(k=>args[k]));return {data:rows[0].r,error:null};}
  catch(e){return {data:null,error:{code:e.code,message:e.message}};}}});
 return {db,as,client};
}
const propose=(c,p={})=>proposeLabAssignment(c,{id:id(1),organizationId:org,userId:ana,...T,competencies:['diagnosis'],requestId:id(90),...p});

test('C4 seeded criteria match the approved template catalog exactly',async()=>{
 const f=await fixture();try{
  const rows=(await f.db.query('select template_key,template_version,criterion_key,reviewer_role from public.lab_template_criteria order by criterion_key')).rows;
  const expected=LAB_CASE_TEMPLATES.flatMap(t=>t.reviewCriteria.map(c=>({template_key:t.templateKey,template_version:t.version,criterion_key:c.criterionKey,reviewer_role:c.reviewerRole}))).sort((a,b)=>a.criterion_key.localeCompare(b.criterion_key));
  assert.deepEqual(rows,expected);
 }finally{await f.db.close();}
});
test('C4 proposals: leaders only, idempotent, one open per person/template, decision is not an assignment',async()=>{
 const f=await fixture();try{
  assert.equal((await propose(f.client(mgr))).applied,true);assert.equal((await propose(f.client(mgr))).applied,false);
  await assert.rejects(propose(f.client(mgr),{competencies:['data']}),/REQUEST_CONFLICT/);
  await assert.rejects(propose(f.client(admin),{id:id(2),requestId:id(91)}),/PROPOSAL_EXISTS/);
  await assert.rejects(propose(f.client(peer),{id:id(3),requestId:id(92)}),/FORBIDDEN/,'learner with access is not a leader');
  await assert.rejects(propose(f.client(outsider),{id:id(4),organizationId:org,requestId:id(93)}),/FORBIDDEN/,'other tenant');
  await assert.rejects(propose(f.client(mgr),{id:id(5),competencies:['technical'],requestId:id(94)}),/INVALID_REQUEST/,'outside template competencies');
  assert.equal((await f.as(ana,'select id from public.lab_assignment_proposals')).length,0,'the person does not see leader-internal proposals');
  assert.equal((await f.as(peer,'select id from public.lab_assignment_proposals')).length,0);
  assert.equal((await decideLabProposal(f.client(admin),id(1),'accepted')).applied,true);
  assert.equal((await decideLabProposal(f.client(admin),id(1),'accepted')).applied,false);
  await assert.rejects(decideLabProposal(f.client(mgr),id(1),'discarded'),/ALREADY_DECIDED/);
  await assert.rejects(decideLabProposal(f.client(peer),id(1),'accepted'),/NOT_FOUND/);
  const {rows}=await f.db.query("select count(*)::int n from information_schema.tables where table_name in ('learning_assignments','learning_evidence_history')");
  assert.equal(rows[0].n,0,'the DRAFT neither needs nor writes assignments or evidence');
 }finally{await f.db.close();}
});
test('C4 runs and per-participant reviews: reviewer ≠ participant, append-only corrections, closed tenants',async()=>{
 const f=await fixture();try{
  await assert.rejects(openLabRun(f.client(mgr),{id:id(10),organizationId:org,...T,participants:[ana,peer]}),/FORBIDDEN/,'manager does not lead peer');
  assert.equal((await openLabRun(f.client(admin),{id:id(10),organizationId:org,...T,participants:[ana,beto,ana]})).applied,true);
  const review=(c,p={})=>recordLabReview(c,{runId:id(10),userId:ana,criterionKey:'investigate-before-commitment',decision:'partially',feedback:'Falta contrastar la fuente.',expectedRevision:0,...p});
  assert.equal((await review(f.client(mgr))).revision,1);
  await assert.rejects(review(f.client(admin)),/REVISION_CONFLICT/,'stale correction');
  assert.equal((await review(f.client(admin),{decision:'meets',feedback:'Corregido tras nueva evidencia.',expectedRevision:1})).revision,2);
  await assert.rejects(review(f.client(ana),{userId:ana,expectedRevision:2}),/NOT_FOUND/,'self review');
  await assert.rejects(review(f.client(mgr),{criterionKey:'invented',expectedRevision:0}),/UNKNOWN_CRITERION/);
  await assert.rejects(review(f.client(outsider),{expectedRevision:2}),/FORBIDDEN/,'leader in another org');
  await assert.rejects(f.as(admin,`update public.lab_criterion_reviews set decision='meets'`));
  await assert.rejects(f.as(admin,`delete from public.lab_criterion_reviews`));
  assert.deepEqual((await f.as(ana,'select revision,decision from public.lab_criterion_reviews order by revision')).map(r=>[r.revision,r.decision]),[[1,'partially'],[2,'meets']],'history kept and visible to the person');
  assert.equal((await f.as(beto,'select * from public.lab_criterion_reviews')).length,0,'participants never see each other');
  assert.equal((await f.as(peer,'select * from public.lab_criterion_reviews')).length,0);
 }finally{await f.db.close();}
});
test('C4 shared outcome: only a leader of every participant, once, never per person',async()=>{
 const f=await fixture();try{
  await openLabRun(f.client(admin),{id:id(20),organizationId:org,...T,participants:[ana,beto]});
  await assert.rejects(recordLabSharedOutcome(f.client(peer),id(20),'x'),/NOT_FOUND/);
  assert.equal((await recordLabSharedOutcome(f.client(mgr),id(20),'Coordinaron alcance; faltó revisar riesgos.')).applied,true);
  await assert.rejects(recordLabSharedOutcome(f.client(admin),id(20),'otra'),/OUTCOME_EXISTS/);
  const cols=(await f.db.query("select column_name from information_schema.columns where table_name='lab_shared_outcomes'")).rows.map(r=>r.column_name);
  assert.ok(!cols.includes('user_id'),'no individual attribution column');
  assert.equal((await f.as(beto,'select summary from public.lab_shared_outcomes')).length,1);
 }finally{await f.db.close();}
});
test('C4 inactive leader or organization loses every write',async()=>{
 const f=await fixture();try{
  await f.db.exec(`update public.organization_memberships set active=false where user_id='${mgr}'`);
  await assert.rejects(propose(f.client(mgr)),/FORBIDDEN/);
  await f.db.exec(`update public.organization_memberships set active=true where user_id='${mgr}';update public.organizations set active=false where id='${org}'`);
  await assert.rejects(propose(f.client(admin),{requestId:id(95)}),/FORBIDDEN/);
  assert.equal(corporateLabEnabled({}),false);
 }finally{await f.db.close();}
});
