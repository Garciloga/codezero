import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {PGlite} from '@electric-sql/pglite';
import {academicDatabase,owner,reviewer,outsider} from './helpers/detroid-academic-db.mjs';
import {loadTs} from './helpers/load-typescript.mjs';
import {attemptService} from '../lib/detroid/attempt-service.ts';
import {FIRST_CHAPTER} from '../lib/detroid/campaign.ts';
import {DETROID_CASE_ACTIVITY,decodeAcademicEvidence} from '../lib/detroid/academic-evidence.ts';
import {competencyProfile} from '../lib/competency-matrix.ts';
const {supabaseAttemptRepository,personalAttemptAccess}=loadTs('lib/detroid/supabase-attempt-repository.ts');
const {supabaseAcademicEvidence,supabaseAcademicEvidenceReader,supabaseAcademicFeedbackReader}=loadTs('lib/detroid/supabase-academic-evidence.ts');
const request='44444444-4444-4444-8444-444444444444';
const input={requestId:request,draft:'Mi propuesta distingue los hechos de las hipótesis. Verificaré la adopción y el objetivo con el cliente antes de comprometer fechas. Acordaré responsables, capacidad y una próxima comprobación del resultado.',assistance:'independent'};
function client(db){return {async rpc(name,args){
 const statements={read_detroid_case_feedback:['select public.read_detroid_case_feedback($1,$2,$3,$4) result',[args.p_actor,args.p_attempt,args.p_before_at,args.p_before_id]],read_detroid_case_evidence:['select public.read_detroid_case_evidence($1,$2) result',[args.p_actor,args.p_attempt]],detroid_attempt_store:['select public.detroid_attempt_store($1,$2,$3,$4,$5) result',[args.p_actor,args.p_action,args.p_id,args.p_expected,args.p_attempt]],submit_detroid_case_evidence:['select public.submit_detroid_case_evidence($1,$2,$3,$4,$5,$6) result',[args.p_actor,args.p_attempt,args.p_expected,args.p_request,args.p_draft,args.p_assistance]]};
 try{const [sql,values]=statements[name];return {data:(await db.query(sql,values)).rows[0].result,error:null};}catch(error){return {data:null,error:{code:error.code,message:error.message}};}
}};}
function service(db){return attemptService({repository:supabaseAttemptRepository(client(db),owner),access:personalAttemptAccess,scenario:async()=>FIRST_CHAPTER,submitEvidence:supabaseAcademicEvidence(client(db)),readEvidence:supabaseAcademicEvidenceReader(client(db)),readFeedback:supabaseAcademicFeedbackReader(client(db))});}
const actor={id:owner,active:true};
async function finished(db,id='attempt-1'){
 const s=service(db);await s.start(actor,{id,organizationId:null,scenarioId:FIRST_CHAPTER.id,scenarioVersion:1,company:'Faro simulado'});
 for(const [i,[node,choice]]of [['request','promise'],['commitment','check'],['review','recover']].entries())await s.submit(actor,id,i,{requestId:'r'+i,node,choice,reason:'Reviso el alcance y sus riesgos antes de comprometerme.',confidence:70,assistance:'independent'});
 return s;
}
async function submit(db,{id='attempt-1',revision=3,body=input,user=owner}={}){return (await db.query('select public.submit_detroid_case_evidence($1,$2,$3,$4,$5,$6) result',[user,id,revision,body.requestId,body.draft,body.assistance])).rows[0].result;}
async function review(db,expected=null,score=3,user=reviewer){return (await db.query('select public.review_training_practice($1,$2,$3,$4,$5,$6,$7,$8,$9) id',[user,request,{diagnosis:score,planning:score,communication:score},'La propuesta distingue hechos y riesgos, identifica responsables y una comprobación; revisaré que sus datos tengan procedencia.',[],expected,'independent',null,'approve'])).rows[0].id;}
test('academic migration refuses schema already installed by earlier QA migrations',async()=>{
 const db=await academicDatabase();
 try{
  const sql=await readFile(new URL('../supabase/migrations/20261028045101_detroid_academic_evidence.sql',import.meta.url),'utf8');
  await assert.rejects(()=>db.exec(sql),/DETROID_ACADEMIC_SCHEMA_PREEXISTS_RECONCILE_FIRST/);
 }finally{await db.close();}
});

test('decoder rejects client scores, short drafts, unknown assistance and malformed request IDs',()=>{
 assert.deepEqual(decodeAcademicEvidence(input),input);
 for(const patch of [{scores:{diagnosis:4}},{draft:'breve'},{assistance:'recognition'},{requestId:'bad'},{draft:'😀'.repeat(60)}])assert.equal(decodeAcademicEvidence({...input,...patch}),null);
});
test('real service → PostgreSQL → academic submission preserves provenance and does not grant a level',async()=>{
 const db=await academicDatabase();try{
  const s=await finished(db),receipt=await s.submitEvidence(actor,'attempt-1',3,input);
  assert.equal(receipt.submissionId,request);assert.equal(receipt.reviewState,'pending_human_review');
  const links=(await db.query('select * from codezero_private.detroid_academic_submissions')).rows;
  assert.equal(links.length,1);assert.equal(links[0].source_commands.length,3);assert.equal(links[0].scenario_version,1);
  const history=(await db.query('select * from public.learning_evidence_history')).rows;
  assert.equal(history.length,1);assert.equal(history[0].review_source,'self');assert.equal(history[0].activity_key,DETROID_CASE_ACTIVITY.key);
  const p=competencyProfile(history,null);assert.ok(p.competencies.every(c=>c.count===0&&c.level===0&&c.weightedScore===null));
  const established=[0,1,2].map(i=>({...history[0],id:'previous-'+i,independent_key:'previous-case-'+i,review_source:'admin',competency_scores:{diagnosis:3,planning:3,communication:3}}));
  assert.deepEqual(competencyProfile([...established,...history],null),competencyProfile(established,null));
  assert.ok(Date.parse(receipt.submittedAt)<=Date.now());
 }finally{await db.close();}
});
test('lost response retry is idempotent and changed bodies or request IDs conflict',async()=>{
 const db=await academicDatabase();try{
  const s=await finished(db);const first=await s.submitEvidence(actor,'attempt-1',3,input);
  assert.deepEqual(await s.submitEvidence(actor,'attempt-1',3,input),first);
  await assert.rejects(()=>submit(db,{body:{...input,draft:input.draft+' Otra conclusión.'}}),/REQUEST_CONFLICT/);
  await assert.rejects(()=>submit(db,{body:{...input,requestId:'55555555-5555-4555-8555-555555555555'}}),/DETROID_ALREADY_SUBMITTED/);
  assert.equal((await db.query('select count(*)::int n from public.learning_practice_submissions')).rows[0].n,1);
 }finally{await db.close();}
});
test('12 application-level duplicate academic requests return one academic submission',async()=>{
 const db=await academicDatabase();try{
  await finished(db);
  // PGlite serializes calls internally; this checks idempotency at the adapter
  // boundary, NOT multiple independent server connections.
  const results=await Promise.allSettled(Array.from({length:12},()=>submit(db)));
  assert.equal(results.filter(r=>r.status==='fulfilled').length,12);
  assert.equal(new Set(results.map(r=>r.value.submissionId)).size,1);
  assert.equal((await db.query('select count(*)::int n from public.learning_practice_submissions')).rows[0].n,1);
  assert.equal((await db.query('select count(*)::int n from codezero_private.detroid_academic_submissions')).rows[0].n,1);
 }finally{await db.close();}
});
test('distinct application-level requests for one completed attempt create at most one submission',async()=>{
 const db=await academicDatabase();try{
  await finished(db);
  const ids=Array.from({length:12},(_,i)=>'55555555-5555-4555-8555-'+String(i+1).padStart(12,'0'));
  const results=await Promise.allSettled(ids.map(id=>submit(db,{body:{...input,requestId:id}})));
  assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
  assert.equal(results.filter(r=>r.status==='rejected'&&/DETROID_ALREADY_SUBMITTED/.test(String(r.reason))).length,11);
  assert.equal((await db.query('select count(*)::int n from public.learning_practice_submissions')).rows[0].n,1);
  assert.equal((await db.query('select count(*)::int n from codezero_private.detroid_academic_submissions')).rows[0].n,1);
 }finally{await db.close();}
});
test('existing human review rejects self review, retains corrections and exposes live review state on retry',async()=>{
 const db=await academicDatabase();try{
  await finished(db);await submit(db);await assert.rejects(()=>review(db,null,3,owner),/SELF_REVIEW_FORBIDDEN/);
  const first=await review(db);await assert.rejects(()=>review(db),/REVIEW_CONFLICT/);
  const corrected=await review(db,first,2);assert.notEqual(corrected,first);
  const rows=(await db.query('select * from public.learning_evidence_history order by observed_at,id')).rows;
  assert.equal(rows.length,3);assert.equal(rows.filter(e=>e.review_source==='admin').length,2);
  const p=competencyProfile(rows,null);assert.equal(p.competencies.find(c=>c.key==='diagnosis').count,1);
  assert.equal(p.competencies.find(c=>c.key==='diagnosis').level,0);
  assert.equal((await submit(db)).reviewState,'reviewed');
 }finally{await db.close();}
});
test('stale revision, inactive profile, foreign owner and incomplete attempt cannot submit',async()=>{
 const db=await academicDatabase();try{
  const s=await finished(db);
  await assert.rejects(()=>s.submitEvidence(actor,'attempt-1',2,input),/REVISION_CONFLICT/);
  await assert.rejects(()=>submit(db,{revision:2}),/REVISION_CONFLICT/);
  await assert.rejects(()=>submit(db,{user:outsider}),/FORBIDDEN/);
  await s.start(actor,{id:'incomplete',organizationId:null,scenarioId:FIRST_CHAPTER.id,scenarioVersion:1,company:'Faro'});
  await assert.rejects(()=>submit(db,{id:'incomplete',revision:0}),/ATTEMPT_NOT_FINISHED/);
  await db.exec('reset role');await db.query('update public.profiles set status=$1 where id=$2',['inactive',owner]);await db.exec('set role service_role');
  await assert.rejects(()=>submit(db),/FORBIDDEN/);
  assert.equal((await db.query('select count(*)::int n from codezero_private.detroid_academic_submissions')).rows[0].n,0);
 }finally{await db.close();}
});
test('private RPC and source links deny anon/authenticated and preserve owner-only history RLS',async()=>{
 const db=await academicDatabase();try{
  await finished(db);await submit(db);await db.exec('reset role');
  for(const role of ['anon','authenticated']){
   await db.exec('set role '+role);
   await assert.rejects(()=>submit(db),error=>error.code==='42501');
   await assert.rejects(()=>db.query('select * from codezero_private.detroid_academic_submissions'),error=>error.code==='42501');
   await db.exec('reset role');
  }
  await db.query("select set_config('request.jwt.claim.sub',$1,false)",[outsider]);await db.exec('set role authenticated');
  assert.equal((await db.query('select count(*)::int n from public.learning_evidence_history')).rows[0].n,0);
  await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[owner]);await db.exec('set role authenticated');
  assert.equal((await db.query('select count(*)::int n from public.learning_evidence_history')).rows[0].n,1);
 }finally{await db.close();}
});
test('catalog mismatch and failing academic trigger roll back source links and submission together',async()=>{
 const db=await academicDatabase();try{
  await finished(db);await db.query('update public.learning_activity_catalog set active=false where content_key=$1',[DETROID_CASE_ACTIVITY.key]);
  await assert.rejects(()=>submit(db),/DETROID_ACTIVITY_UNAVAILABLE/);
  await db.query('update public.learning_activity_catalog set active=true where content_key=$1',[DETROID_CASE_ACTIVITY.key]);
  await db.exec("reset role;create function public.fail_fixture() returns trigger language plpgsql as $$begin raise exception 'FIXTURE_FAILURE';end$$;create trigger fail_fixture after insert on codezero_private.detroid_academic_submissions for each row execute function public.fail_fixture();set role service_role;");
  await assert.rejects(()=>submit(db),/FIXTURE_FAILURE/);
  assert.equal((await db.query('select count(*)::int n from public.learning_practice_submissions')).rows[0].n,0);
  assert.equal((await db.query('select count(*)::int n from public.learning_evidence_history')).rows[0].n,0);
 }finally{await db.close();}
});
test('disk reopen preserves academic link and a fresh service recovers the same receipt',async()=>{
 const folder=await mkdtemp(join(tmpdir(),'detroid-academic-'));let db;
 try{
  db=await academicDatabase(folder);const s=await finished(db);const receipt=await s.submitEvidence(actor,'attempt-1',3,input);
  await db.close();db=new PGlite(folder);await db.exec('set role service_role');
  assert.deepEqual(await service(db).submitEvidence(actor,'attempt-1',3,input),receipt);
 }finally{if(db&&!db.closed)await db.close();await rm(folder,{recursive:true,force:true});}
});
test('HTTP handler → service → PostgreSQL saves evidence, rejects forged input and preserves conflict/privacy semantics',async()=>{
 const db=await academicDatabase();try{
  const s=await finished(db);let signed=true,rate=true;
  const routes=loadTs('app/api/detroid/route.ts',{
   '../../../lib/detroid/server':{detroidEnabled:()=>true,personalDetroidSession:async()=>signed?{actor,service:s}:null},
   '../../../lib/rate-limit':{consumeRateLimit:async()=>({allowed:rate})},
  });
  const body={action:'submit_evidence',id:'attempt-1',revision:3,submission:input};
  const post=(value=body,origin='https://qa.example.test')=>routes.POST(new Request('https://qa.example.test/api/detroid',{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify(value)}));
  assert.equal((await post(body,'https://foreign.example.test')).status,403);
  assert.equal((await post({...body,ownerId:outsider})).status,400);
  assert.equal((await post({...body,submission:{...input,scores:{diagnosis:4}}})).status,400);
  signed=false;assert.equal((await post()).status,401);signed=true;
  rate=false;assert.equal((await post()).status,429);rate=true;
  const saved=await post();assert.equal(saved.status,200);assert.equal(saved.headers.get('cache-control'),'private, no-store');
  assert.equal((await saved.json()).submissionId,request);assert.equal((await post()).status,200);
  assert.equal((await post({...body,revision:2})).status,409);
  assert.equal((await post({...body,submission:{...input,draft:input.draft+' Cambié la propuesta.'}})).status,409);
  await db.exec('reset role');await db.query('update public.profiles set status=$1 where id=$2',['inactive',owner]);await db.exec('set role service_role');
  assert.equal((await post()).status,403);
 }finally{await db.close();}
});

test('status reads no delivery, pending and reviewed without exposing drafts; rename retains source revision',async()=>{
 const db=await academicDatabase();try{
  const s=await finished(db);
  assert.deepEqual(await s.submission(actor,'attempt-1'),{id:'attempt-1',revision:3,receipt:null});
  await s.submitEvidence(actor,'attempt-1',3,input);
  const pending=await s.submission(actor,'attempt-1');assert.equal(pending.receipt.reviewState,'pending_human_review');
  assert.deepEqual(Object.keys(pending.receipt).sort(),['activityKey','attemptId','reviewState','sourceRevision','submissionId','submittedAt'].sort());
  await review(db);await s.rename(actor,'attempt-1',3,'Nueva empresa');
  const reviewed=await s.submission(actor,'attempt-1');assert.equal(reviewed.revision,4);assert.equal(reviewed.receipt.sourceRevision,3);assert.equal(reviewed.receipt.reviewState,'reviewed');
  await assert.rejects(()=>db.query('select public.read_detroid_case_evidence($1,$2)',[outsider,'attempt-1']),/FORBIDDEN/);
  await db.exec('reset role');
  for(const role of ['anon','authenticated']){
   await db.exec('set role '+role);await assert.rejects(()=>db.query('select public.read_detroid_case_evidence($1,$2)',[owner,'attempt-1']),e=>e.code==='42501');await db.exec('reset role');
  }
  await db.query('update public.profiles set status=$1 where id=$2',['inactive',owner]);await db.exec('set role service_role');
  await assert.rejects(()=>s.submission(actor,'attempt-1'),/FORBIDDEN/);
 }finally{await db.close();}
});
test('unavailable RPC and malformed status fail closed instead of returning an empty receipt',async()=>{
 for(const result of [{data:null,error:{code:'42883'}},{data:{submissionId:request},error:null}]){
  const read=supabaseAcademicEvidenceReader({rpc:async()=>result});
  await assert.rejects(()=>read(actor,{id:'attempt-1',ownerId:owner,organizationId:null,revision:3}),/ACADEMIC_SUBMISSION_UNAVAILABLE|INVALID_ACADEMIC_RECEIPT/);
 }
});
test('status HTTP read uses the authorized service and private no-store responses',async()=>{
 const db=await academicDatabase();try{
  const s=await finished(db);let signed=true;
  const routes=loadTs('app/api/detroid/route.ts',{
   '../../../lib/detroid/server':{detroidEnabled:()=>true,personalDetroidSession:async()=>signed?{actor,service:s}:null},
   '../../../lib/rate-limit':{consumeRateLimit:async()=>({allowed:true})},
  });
  const get=()=>routes.GET(new Request('https://qa.example.test/api/detroid?id=attempt-1&view=submission'));
  const response=await get();assert.equal(response.status,200);assert.equal(response.headers.get('cache-control'),'private, no-store');assert.equal((await response.json()).receipt,null);
  await s.submitEvidence(actor,'attempt-1',3,input);assert.equal((await (await get()).json()).receipt.submissionId,request);
  signed=false;assert.equal((await get()).status,401);
 }finally{await db.close();}
});

test('participant feedback reuses human corrections, excludes self review and preserves private provenance',async()=>{
 const db=await academicDatabase();try{
  const s=await finished(db);assert.equal((await s.feedback(actor,'attempt-1')).feedback,null);
  await s.submitEvidence(actor,'attempt-1',3,input);assert.deepEqual((await s.feedback(actor,'attempt-1')).feedback.reviews,[]);
  const first=await review(db),second=await review(db,first,2);
  const result=await s.feedback(actor,'attempt-1');assert.equal(result.feedback.reviews.length,2);assert.equal(result.feedback.reviews[0].id,second);
  const record=result.feedback.reviews[0];assert.equal(record.source,'admin');assert.ok(record.feedback.includes('La propuesta'));assert.equal(record.rubricVersion,'competency-rubric-v1');
  assert.deepEqual(Object.keys(record).sort(),['id','reviewedAt','source','feedback','assistance','criticalErrors','rubricVersion'].sort());
  for(const key of ['draft','competency_scores','reviewed_by','user_id','organization_id'])assert.ok(!JSON.stringify(result).includes('"'+key+'"'));
  await s.rename(actor,'attempt-1',3,'Nueva empresa');const renamed=await s.feedback(actor,'attempt-1');assert.equal(renamed.revision,4);assert.equal(renamed.feedback.sourceRevision,3);
  assert.equal((await db.query('select count(*)::int n from public.learning_evidence_history')).rows[0].n,3);
 }finally{await db.close();}
});
test('feedback pagination keeps timestamp ties, UUID order and microseconds across new corrections',async()=>{
 const db=await academicDatabase();try{
  const s=await finished(db);await s.submitEvidence(actor,'attempt-1',3,input);let expected=null;
  for(let i=0;i<12;i++){
   await review(db,expected,2+i%2);
   // Embedded PostgreSQL can give adjacent transactions identical timestamps.
   // Optimistic review uses the canonical timestamp/UUID order, not insertion order.
   expected=(await db.query("select id from public.learning_evidence_history where submission_id=$1 and review_source='admin' order by observed_at desc,id desc limit 1",[request])).rows[0].id;
  }
  const secondStart=new Date(Date.now()-86400000).toISOString().slice(0,19);
  // Fixture-only timestamps reproduce identical transaction times and sub-ms ties.
  await db.query("update public.learning_evidence_history set observed_at=$1 where review_source='admin'",[secondStart+'.123456Z']);
  const ids=(await db.query("select id from public.learning_evidence_history where review_source='admin' order by id desc")).rows.map(r=>r.id);
  await db.query("update public.learning_evidence_history set observed_at=$1 where id=$2",[secondStart+'.123455Z',ids.at(-1)]);
  const first=(await s.feedback(actor,'attempt-1')).feedback;assert.equal(first.reviews.length,10);assert.ok(first.nextCursor.startsWith(secondStart+'.123456Z~'));
  const latest=await review(db,first.reviews[0].id);
  const second=(await s.feedback(actor,'attempt-1',first.nextCursor)).feedback;assert.equal(second.reviews.length,2);assert.equal(second.nextCursor,null);
  assert.deepEqual([...first.reviews,...second.reviews].map(r=>r.id),ids);
  assert.equal((await s.feedback(actor,'attempt-1')).feedback.reviews[0].id,latest);
 }finally{await db.close();}
});
test('feedback RPC denies foreign/inactive actors and all direct client roles; errors never become empty history',async()=>{
 const db=await academicDatabase();try{
  const s=await finished(db);await s.submitEvidence(actor,'attempt-1',3,input);await review(db);
  const read=(user=owner)=>db.query('select public.read_detroid_case_feedback($1,$2)',[user,'attempt-1']);
  await assert.rejects(()=>read(outsider),/FORBIDDEN/);
  await assert.rejects(()=>s.feedback(actor,'attempt-1','invalid'),/INVALID_FEEDBACK_CURSOR/);
  await assert.rejects(()=>db.query('select public.read_detroid_case_feedback($1,$2,$3,$4)',[owner,'attempt-1','2026-10-26T12:00:00Z',null]),/INVALID_FEEDBACK_CURSOR/);
  await db.exec('reset role');
  for(const role of ['anon','authenticated']){await db.exec('set role '+role);await assert.rejects(()=>read(),e=>e.code==='42501');await db.exec('reset role');}
  await db.query('update public.profiles set status=$1 where id=$2',['inactive',owner]);await db.exec('set role service_role');await assert.rejects(()=>s.feedback(actor,'attempt-1'),/FORBIDDEN/);
 }finally{await db.close();}
 for(const result of [{data:null,error:{code:'42883'}},{data:{reviews:[]},error:null}])await assert.rejects(()=>supabaseAcademicFeedbackReader({rpc:async()=>result})(actor,{id:'attempt-1',ownerId:owner,organizationId:null,revision:3},null),/ACADEMIC_SUBMISSION_UNAVAILABLE|INVALID_ACADEMIC_FEEDBACK/);
});
test('HTTP feedback endpoint binds session and attempt, validates cursors and preserves no-store',async()=>{
 const db=await academicDatabase();try{
  const s=await finished(db);await s.submitEvidence(actor,'attempt-1',3,input);await review(db);let signed=true;
  const routes=loadTs('app/api/detroid/route.ts',{
   '../../../lib/detroid/server':{detroidEnabled:()=>true,personalDetroidSession:async()=>signed?{actor,service:s}:null},
   '../../../lib/rate-limit':{consumeRateLimit:async()=>({allowed:true})},
  });
  const get=(extra='')=>routes.GET(new Request('https://qa.example.test/api/detroid?id=attempt-1&view=feedback'+extra));
  const response=await get();assert.equal(response.status,200);assert.equal(response.headers.get('cache-control'),'private, no-store');assert.equal((await response.json()).feedback.reviews.length,1);
  for(const query of ['&before=bad','&before=&before=','&user_id='+outsider])assert.equal((await get(query)).status,400);
  assert.equal((await routes.GET(new Request('https://qa.example.test/api/detroid?id=attempt-1&view=submission&before=bad'))).status,400);
  signed=false;assert.equal((await get()).status,401);
 }finally{await db.close();}
});
