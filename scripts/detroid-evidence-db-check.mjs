/** B2 option (a) against the real role-training RPCs in disposable PostgreSQL. No remote database. */
import {PGlite} from '@electric-sql/pglite';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {FIRST_CHAPTER,RENEWAL_CASE} from '../lib/detroid/campaign.ts';
import {evidenceCandidate,reviewedEvidence} from '../lib/detroid/evidence.ts';
import {competencyProfile,DEFAULT_JOB_PROFILES} from '../lib/competency-matrix.ts';
import {draftForReview} from '../lib/detroid/evidence.ts';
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
 
 await db.exec(readFileSync('supabase/local_qa_drafts/detroid_attempt_store.DRAFT.sql','utf8'));
 await db.exec(readFileSync('supabase/local_qa_drafts/detroid_review_submissions.DRAFT.sql','utf8'));
 const check=async(name,f)=>{await f();checks++;console.log('PASS',name);};
 const learner=id(3),admin=id(1),manager=id(2);
 const cmd=(i,node,choice)=>({requestId:'r'+i,node,choice,reason:'Revisé los datos disponibles y los compromisos del cliente.',confidence:60,assistance:'independent'});
 const path1=[cmd(1,'request','investigate'),cmd(2,'findings','ask'),cmd(3,'coordination','scope'),cmd(4,'commitment','check'),cmd(5,'review','recover')];
 const attempt=(aid,scenario,commands,owner=learner)=>({id:aid,ownerId:owner,organizationId:null,scenarioId:scenario.id,scenarioVersion:scenario.version,company:'Horizonte',revision:commands.length,commands});
 const store=a=>db.query('insert into codezero_private.detroid_attempts(id,owner_id,scenario_id,scenario_version,company,revision,commands) values($1,$2,$3,$4,$5,$6,$7)',[a.id,a.ownerId,a.scenarioId,a.scenarioVersion,a.company,a.revision,JSON.stringify(a.commands)]);
 const a1=attempt('att-1',FIRST_CHAPTER,path1);await store(a1);
 const c1=evidenceCandidate(FIRST_CHAPTER,a1,'2026-10-20T00:00:00Z');const draft=draftForReview(FIRST_CHAPTER,c1,'Investigué uso e historial, acordé objetivo y responsable con el cliente, condicioné la fecha a capacidad y comprobaré la recuperación en dos semanas.');
 const submit=(actor,request,candidate=c1,text=draft)=>db.query('select public.submit_detroid_review($1,$2,$3,$4) id',[actor,request,candidate,text]).then(r=>r.rows[0].id);
 const count=async t=>Number((await db.query('select count(*) n from '+t)).rows[0].n);
 await check('finished attempt becomes one submission with no self or auto evidence; retry is idempotent',async()=>{
  assert.equal(await submit(learner,id(500)),id(500));assert.equal(await submit(learner,id(501)),id(500));
  assert.equal(await count('public.learning_practice_submissions'),1);assert.equal(await count('public.learning_evidence_history'),0);
  const row=(await db.query('select answers,self_scores from public.learning_practice_submissions')).rows[0];assert.ok(Array.isArray(row.answers));assert.deepEqual(row.self_scores,{});
 });
 await check('other people, stale revisions, corporate context and unknown rubric are rejected',async()=>{
  await assert.rejects(()=>submit(id(4),id(502)),/FORBIDDEN/);
  await assert.rejects(()=>submit(learner,id(503),{...c1,attemptRevision:4,key:'detroid:att-1:r4'}),/STALE_CANDIDATE/);
  await assert.rejects(()=>submit(learner,id(504),{...c1,organizationId:id(10)}),/FORBIDDEN/);
  await assert.rejects(()=>submit(learner,id(505),{...c1,rubricVersion:'other'}),/INVALID_ACTIVITY/);
  await assert.rejects(()=>submit(learner,id(506),c1,'corto'),/INVALID_SUBMISSION/);
  await assert.rejects(()=>submit(learner,id(507),c1,draft+' cambiado'),/REQUEST_CONFLICT/);
  await db.query("update codezero_private.detroid_attempts set revision=6 where id='att-1'");
  await assert.rejects(()=>submit(learner,id(508)),/STALE_CANDIDATE/);
  await db.query("update codezero_private.detroid_attempts set revision=5 where id='att-1'");
 });
 const feedback='Diagnóstico sólido; el plan carece de una verificación medible del resultado.';
 await check('existing review RPC produces canonical evidence with independent_key = caseId; self review denied',async()=>{
  await assert.rejects(()=>db.query('select public.review_training_practice($1,$2,$3,$4,$5)',[learner,id(500),{planning:2,diagnosis:3,communication:3},feedback,[]]));
  await assert.rejects(()=>db.query('select public.review_training_practice($1,$2,$3,$4,$5)',[manager,id(500),{planning:2,diagnosis:3,communication:3},feedback,[]]),/FORBIDDEN/); // personal context: platform admin only
  await assert.rejects(()=>db.query('select public.review_training_practice($1,$2,$3,$4,$5)',[admin,id(500),{negotiation:3},feedback,[]]));
  await db.query('select public.review_training_practice($1,$2,$3,$4,$5)',[admin,id(500),{planning:2,diagnosis:3,communication:3},feedback,[]]);
  const h=(await db.query('select * from public.learning_evidence_history')).rows;assert.equal(h.length,1);
  assert.equal(h[0].independent_key,'detroid:account-in-risk');assert.equal(h[0].activity_key,'detroid:account-in-risk');assert.equal(h[0].review_source,'admin');assert.equal(h[0].kind,'deliverable');assert.equal(h[0].rubric_version,'competency-rubric-v1');
  // Same canonical shape the pure contract predicts.
  const pure=reviewedEvidence(c1,{id:'x',reviewerId:admin,reviewerRole:'admin',scores:{planning:2,diagnosis:3,communication:3},criticalErrors:[],feedback,reviewedAt:'2026-10-21T00:00:00Z'});
  for(const k of ['independent_key','activity_key','kind','assistance','review_source'])assert.equal(h[0][k],pure[k],k);
 });
 await check('reevaluation in a different case is a separate independent record that raises the canonical level',async()=>{
  const p2=[cmd(1,'brief','evidence'),cmd(2,'meeting','plan'),cmd(3,'terms','conditional')];
  const a2=attempt('att-2',RENEWAL_CASE,p2);await store(a2);const c2=evidenceCandidate(RENEWAL_CASE,a2,'2026-10-24T00:00:00Z');
  await submit(learner,id(600),c2,draftForReview(RENEWAL_CASE,c2));
  await db.query('select public.review_training_practice($1,$2,$3,$4,$5)',[admin,id(600),{planning:3,negotiation:3,communication:3},feedback,[]]);
  const rows=(await db.query("select id,user_id,organization_id,activity_key,independent_key,kind,competency_scores,assistance,review_source,observed_at::text,reevaluation_of,critical_errors,feedback from public.learning_evidence_history")).rows.map(r=>({...r,observed_at:new Date(r.observed_at).toISOString()}));
  assert.deepEqual(rows.map(r=>r.independent_key).sort(),['detroid:account-in-risk','detroid:renewal-scope']);
  const prior=['x','y'].map(k=>({id:k,user_id:learner,organization_id:null,activity_key:'c-'+k,independent_key:'c-'+k,kind:'deliverable',competency_scores:{planning:2},assistance:'independent',review_source:'manager',observed_at:new Date().toISOString(),critical_errors:[]}));
  const planning=competencyProfile([...prior,...rows],DEFAULT_JOB_PROFILES[0],new Date(Date.now()+60000)).competencies.find(c=>c.key==='planning');
  assert.equal(planning.count,4);assert.equal(planning.level,3);
 });
 console.log(checks+' database checks passed');
}finally{await db.close();}
