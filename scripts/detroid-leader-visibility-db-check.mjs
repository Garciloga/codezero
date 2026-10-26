/** Leader visibility policy for Detroid data, against the real role-training RLS/RPCs in PGlite. */
import {PGlite} from '@electric-sql/pglite';
import {trainingCatalogSeed} from './role-training-catalog.mjs';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {FIRST_CHAPTER,RENEWAL_CASE} from '../lib/detroid/campaign.ts';
import {competencyProfile,DEFAULT_JOB_PROFILES} from '../lib/competency-matrix.ts';
const db=new PGlite();let checks=0;
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
try{
 await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;
 create schema auth;create schema codezero_private;grant usage on schema auth,public,codezero_private to authenticated,service_role;
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 create table public.profiles(id uuid primary key,status text,role text,plan_name text default 'enterprise');
 create table public.certificates(id uuid primary key default gen_random_uuid(),user_id uuid,certificate_type text,title text,metadata jsonb,unique(user_id,certificate_type));
 create table public.organizations(id uuid primary key,active boolean);
 create table public.organization_memberships(organization_id uuid,user_id uuid,active boolean,role text,display_name text,primary key(organization_id,user_id));
 create table codezero_private.organization_access(organization_id uuid,viewer_id uuid,target_id uuid,primary key(organization_id,viewer_id,target_id));
 grant select on codezero_private.organization_access to authenticated,service_role;
 create table public.learning_assignments(organization_id uuid,user_id uuid,activity_key text,activity_type text check(activity_type in ('lesson','exam','project')),activity_id bigint,title text,competency text,primary key(organization_id,user_id,activity_key));
 create table public.learning_evidence(organization_id uuid,user_id uuid,activity_key text,completed boolean,score integer,observed_at timestamptz default now(),primary key(organization_id,user_id,activity_key));
 create table public.organization_audit_log(id uuid default gen_random_uuid(),organization_id uuid,actor_id uuid,target_id uuid,action text,metadata jsonb);
 insert into public.profiles(id,status,role) values('${id(1)}','active','owner'),('${id(2)}','active','student'),('${id(3)}','active','student'),('${id(4)}','active','student'),('${id(5)}','suspended','student');
 insert into public.organizations values('${id(10)}',true),('${id(20)}',true);
 insert into public.organization_memberships(organization_id,user_id,active,role) values('${id(10)}','${id(1)}',true,'owner'),('${id(10)}','${id(2)}',true,'manager'),('${id(10)}','${id(3)}',true,'learner'),('${id(20)}','${id(4)}',true,'learner');
 insert into codezero_private.organization_access values('${id(10)}','${id(1)}','${id(3)}'),('${id(10)}','${id(2)}','${id(3)}'),('${id(10)}','${id(3)}','${id(3)}'),('${id(20)}','${id(4)}','${id(4)}');
 grant all on all tables in schema public to service_role;grant select on public.profiles to authenticated;alter table codezero_private.organization_access enable row level security;create policy access_own on codezero_private.organization_access for select to authenticated using(viewer_id=auth.uid());alter table public.profiles enable row level security;create policy own_profile on public.profiles for select to authenticated using(id=auth.uid());`);
 if(process.env.CODEZERO_ROLE_TRAINING_MIGRATION){await db.exec(readFileSync(process.env.CODEZERO_ROLE_TRAINING_MIGRATION,'utf8'));}else{
 await db.exec(readFileSync('supabase/sandbox/migrations/20261008032420_role_training_phases_0_1.sql','utf8'));
 await db.exec(readFileSync('supabase/sandbox/migrations/20261008033010_role_training_included_diploma.sql','utf8'));
 await db.exec(readFileSync('supabase/sandbox/migrations/20261008042551_project_approval_workflows.sql','utf8'));
 await db.exec(readFileSync('supabase/sandbox/migrations/20261008042816_project_review_delegation_scope.sql','utf8'));
 }
 
 await db.exec(trainingCatalogSeed());
 await db.exec('alter table codezero_private.organization_access add column can_manage boolean not null default true');
 await db.exec(readFileSync('supabase/local_qa_drafts/detroid_attempt_store.DRAFT.sql','utf8'));
 await db.exec(readFileSync('supabase/local_qa_drafts/detroid_academic_evidence.DRAFT.sql','utf8'));
 await db.exec(readFileSync('supabase/local_qa_drafts/detroid_leader_visibility.DRAFT.sql','utf8'));

 const check=async(name,f)=>{await f();checks++;console.log('PASS',name);};
 // id(1) org owner, id(2) manager with access to id(3) learner, id(4) learner of another org.
 const owner=id(1),leader=id(2),learner=id(3),org=id(10);
 const as=async(user,f)=>{await db.exec('set role authenticated');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[user]);try{return await f();}finally{await db.exec('reset role');}};
 const detroid=(await db.query("select id from public.learning_activity_catalog where content_key='detroid-cs-am-renewal-adoption'")).rows[0].id;
 const course=(await db.query("select id from public.learning_activity_catalog where content_key not like 'detroid%' and kind='deliverable' order by id limit 1")).rows[0].id;
 const draft='Entrega Detroid con decisiones, justificaciones y entregable de cierre suficientemente detallado para la revisión humana del caso.';
 // Corporate Detroid submissions are not yet produced by the app (attempts are personal); inserted here as data.
 await db.query("insert into public.learning_practice_submissions(id,user_id,organization_id,activity_id,draft,self_scores,assistance,answers) values($1,$2,$3,$4,$5,'{}','independent','[]'),($6,$2,$3,$7,$5,'{}','independent','[]')",[id(700),learner,org,detroid,draft,id(701),course]);
 const visible=async user=>(await as(user,()=>db.query('select id from public.learning_practice_submissions order by id'))).rows.map(r=>r.id);
 const set=(actor,access)=>db.query('select public.set_detroid_leader_access($1,$2,$3) v',[actor,org,access]).then(r=>r.rows[0].v);
 const feedback='Revisión: decisiones fundamentadas, falta una verificación medible del acuerdo de adopción.';
 const review=(actor,sub)=>db.query('select public.review_training_practice($1,$2,$3,$4,$5)',[actor,sub,{diagnosis:3,planning:3,communication:2},feedback,[]]);
 await check('default none: leader sees other submissions but no Detroid ones; learner and owner unaffected',async()=>{
  assert.deepEqual(await visible(leader),[id(701)]);assert.deepEqual(await visible(learner),[id(700),id(701)]);assert.deepEqual(await visible(owner),[id(700),id(701)]);
  assert.equal((await db.query('select public.detroid_leader_access_setting($1) v',[org])).rows[0].v,'none');
 });
 await check('only organization owner/admin changes the policy, and each change is audited once',async()=>{
  await assert.rejects(()=>set(leader,'view'),/FORBIDDEN/);await assert.rejects(()=>set(learner,'review'),/FORBIDDEN/);await assert.rejects(()=>set(id(4),'view'),/FORBIDDEN/);
  await assert.rejects(()=>set(owner,'everything'),/INVALID_ACCESS/);
  assert.equal(await set(owner,'view'),'view');assert.equal(await set(owner,'view'),'view');
  const audit=(await db.query("select metadata from public.organization_audit_log where action='detroid_leader_access_changed'")).rows;assert.deepEqual(audit.map(a=>a.metadata),[{from:'none',to:'view'}]);
 });
 await check('view: leader reads the Detroid submission of reachable people but cannot review it',async()=>{
  assert.deepEqual(await visible(leader),[id(700),id(701)]);
  assert.deepEqual(await visible(id(4)),[]);
  await assert.rejects(()=>review(leader,id(700)),/DETROID_REVIEW_NOT_ALLOWED/);
  assert.equal(Number((await db.query('select count(*) n from public.learning_evidence_history where submission_id=$1',[id(700)])).rows[0].n),0);
 });
 await check('review: leader can review; revoking to none hides submission and resulting evidence again',async()=>{
  await set(owner,'review');await review(leader,id(700));
  const leaderHistory=async()=>(await as(leader,()=>db.query("select id from public.learning_evidence_history where activity_key like 'detroid%'"))).rows.length;
  assert.equal(await leaderHistory(),1);
  await set(owner,'none');assert.deepEqual(await visible(leader),[id(701)]);assert.equal(await leaderHistory(),0);
  assert.equal((await as(learner,()=>db.query("select id from public.learning_evidence_history where activity_key like 'detroid%'"))).rows.length,1);
  await assert.rejects(()=>review(leader,id(700)),/DETROID_REVIEW_NOT_ALLOWED|REVIEW_CONFLICT/);
 });
 await check('owner reviews regardless of the leader policy; non-Detroid reviews are unchanged',async()=>{
  const n=Number((await db.query('select count(*) n from public.learning_evidence_history')).rows[0].n);
  await db.query('select public.review_training_practice($1,$2,$3,$4,$5,$6)',[owner,id(700),{diagnosis:3,planning:3,communication:3},feedback,[],(await db.query("select id from public.learning_evidence_history where submission_id=$1 order by observed_at desc limit 1",[id(700)])).rows[0].id]);
  assert.equal(Number((await db.query('select count(*) n from public.learning_evidence_history')).rows[0].n),n+1);
  // Policy is 'none' here: the leader still reviews a non-Detroid deliverable exactly as before.
  const comps=(await db.query('select competencies from public.learning_activity_catalog where id=$1',[course])).rows[0].competencies;
  await db.query('select public.review_training_practice($1,$2,$3,$4,$5)',[leader,id(701),Object.fromEntries(comps.map(c=>[c,3])),feedback,[]]);
  assert.equal(Number((await db.query('select count(*) n from public.learning_evidence_history where submission_id=$1',[id(701)])).rows[0].n),1);
 });
 await check('company attempt → shared academic submission under the organization → leader policy applies',async()=>{
  await set(owner,'none');
  const commands=[['request','investigate'],['findings','ask'],['coordination','scope'],['commitment','check'],['review','recover']].map(([node,choice],i)=>({requestId:'c'+i,node,choice,reason:'Reviso los datos y el compromiso con el cliente.',confidence:60,assistance:'independent'}));
  const attempt={id:'company-1',ownerId:learner,organizationId:org,scenarioId:'account-in-risk',scenarioVersion:1,company:'Horizonte',revision:0,commands:[]};
  const call=(action,a,expected=null)=>db.query('select public.detroid_attempt_store($1,$2,$3,$4,$5) r',[learner,action,a.id,expected,a]).then(x=>x.rows[0].r);
  assert.equal((await call('insert',attempt)).attempt.organizationId,org);
  for(let i=0;i<commands.length;i++)await call('compare_and_swap',{...attempt,revision:i+1,commands:commands.slice(0,i+1)},i);
  // Not a member of org: cannot even start a company attempt there.
  await assert.rejects(()=>db.query('select public.detroid_attempt_store($1,$2,$3,$4,$5)',[id(4),'insert','company-x',null,{...attempt,id:'company-x',ownerId:id(4)}]),/FORBIDDEN/);
  const text='Investigué uso e historial, acordé objetivo y responsable con el cliente, condicioné la fecha a capacidad y comprobaré la recuperación en dos semanas.';
  await db.query('select public.submit_detroid_case_evidence($1,$2,$3,$4,$5,$6)',[learner,'company-1',5,id(800),text,'independent']);
  const row=(await db.query('select organization_id from public.learning_practice_submissions where id=$1',[id(800)])).rows[0];assert.equal(row.organization_id,org);
  assert.ok(!(await visible(leader)).includes(id(800)));
  await set(owner,'view');assert.ok((await visible(leader)).includes(id(800)));
  await assert.rejects(()=>db.query('select public.review_training_practice($1,$2,$3,$4,$5)',[leader,id(800),{diagnosis:3,planning:3,communication:3},feedback,[]]),/DETROID_REVIEW_NOT_ALLOWED/);
  await set(owner,'review');await db.query('select public.review_training_practice($1,$2,$3,$4,$5)',[leader,id(800),{diagnosis:3,planning:3,communication:3},feedback,[]]);
  const fb=(await db.query('select public.read_detroid_case_feedback($1,$2) r',[learner,'company-1'])).rows[0].r;assert.equal(fb.submissionId,id(800));assert.equal(fb.reviews.length,1); // learner reads the company-context review
  // Leaving the organization closes the company attempt for its owner too.
  await db.query("update public.organization_memberships set active=false where organization_id=$1 and user_id=$2",[org,learner]);
  await assert.rejects(()=>call('read',attempt),/FORBIDDEN/);
 });
 console.log(checks+' database checks passed');
}finally{await db.close();}
