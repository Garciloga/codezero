import test from 'node:test';
import assert from 'node:assert/strict';
import {reviewDatabase,dispatchClient,learnerSession,reviewerSession} from './helpers/detroid-f2-review-db.mjs';
import {owner,reviewer} from './helpers/detroid-academic-db.mjs';
import {loadTs} from './helpers/load-typescript.mjs';
import {attemptService} from '../lib/detroid/attempt-service.ts';
import {FIRST_CHAPTER} from '../lib/detroid/campaign.ts';
const {sessionBoundDetroidClient}=loadTs('lib/detroid/session-client.ts');
const {supabaseAttemptRepository,personalAttemptAccess}=loadTs('lib/detroid/supabase-attempt-repository.ts');
const {supabaseAcademicEvidence,supabaseAcademicLifecycleReader}=loadTs('lib/detroid/supabase-academic-evidence.ts');
const {supabaseDetroidHumanReview,decodeDetroidReviewForm,legacyDetroidReviewRequestId}=loadTs('lib/detroid/human-review.ts');
const submission='77777777-7777-4777-8777-777777777777';
const input={requestId:'99999999-9999-4999-8999-999999999999',submissionId:submission,expected:null,scores:{diagnosis:3,planning:3,communication:3},feedback:'La propuesta distingue hechos de hipótesis, identifica responsables y propone una comprobación con evidencia.',errors:[],assistance:'independent'};
function form(value=input){const f=new FormData();for(const [k,v] of Object.entries({request_id:value.requestId,submission_id:value.submissionId,expected:value.expected??'',feedback:value.feedback,assistance:value.assistance,score_diagnosis:String(value.scores.diagnosis),score_planning:String(value.scores.planning),score_communication:String(value.scores.communication)}))f.set(k,v);for(const e of value.errors)f.append('errors',e);return f;}
async function fixture(){
 const db=await reviewDatabase();const client=(actor,session)=>sessionBoundDetroidClient(dispatchClient(db,actor,session),{actorId:actor,sessionId:session});
 const c=client(owner,learnerSession),actor={id:owner,active:true};
 const service=attemptService({repository:supabaseAttemptRepository(c,owner),access:personalAttemptAccess,scenario:async()=>FIRST_CHAPTER,submitEvidence:supabaseAcademicEvidence(c),readLifecycle:supabaseAcademicLifecycleReader(c)});
 await service.start(actor,{id:'human-review',organizationId:null,scenarioId:FIRST_CHAPTER.id,scenarioVersion:1,company:'Faro'});
 for(const [i,[node,choice]]of [['request','promise'],['commitment','check'],['review','recover']].entries())await service.submit(actor,'human-review',i,{requestId:'r'+i,node,choice,reason:'Compruebo datos y capacidad antes de fijar un compromiso.',confidence:70,assistance:'independent'});
 await service.submitEvidence(actor,'human-review',3,{requestId:submission,draft:'La propuesta distingue los hechos de las hipótesis. Verificaré el objetivo y la capacidad antes de comprometer fechas, documentaré riesgos y responsables y acordaré una comprobación del resultado.',assistance:'guided'});
 return {db,service,actor,review:supabaseDetroidHumanReview(client(reviewer,reviewerSession),reviewer),selfReview:supabaseDetroidHumanReview(c,owner)};
}
test('review transport closes extra fields, duplicate controls and malformed scores; legacy key is deterministic and scoped',()=>{
 assert.deepEqual(decodeDetroidReviewForm(form()),input);
 for(const [key,value]of [['score_diagnosis',''],['score_diagnosis','3.0'],['ownerId',owner],['expected','bad'],['feedback','short']]){const f=form();f.set(key,value);assert.equal(decodeDetroidReviewForm(f),null);}
 const duplicate=form();duplicate.append('score_diagnosis','4');assert.equal(decodeDetroidReviewForm(duplicate),null);
 const a=legacyDetroidReviewRequestId(reviewer,submission,null);assert.equal(a,legacyDetroidReviewRequestId(reviewer,submission,null));assert.notEqual(a,legacyDetroidReviewRequestId(owner,submission,null));
});
test('review/correction and lost response retries commit once, preserve source history and record explicit predecessor',async()=>{
 const f=await fixture();try{
  const first=await f.review(input);assert.deepEqual(await f.review(input),first);
  await assert.rejects(f.review({...input,feedback:input.feedback+' Cambio.'}),/REQUEST_CONFLICT/);
  const correction={...input,requestId:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',expected:first.reviewId,scores:{diagnosis:2,planning:3,communication:3}};
  const second=await f.review(correction);assert.equal(second.supersedesReviewId,first.reviewId);
  assert.deepEqual(await f.review(input),first);assert.deepEqual(await f.review(correction),second);
  await assert.rejects(f.review({...correction,requestId:'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',expected:null}),/REVIEW_CONFLICT/);
  const state=(await f.service.lifecycle(f.actor,'human-review')).lifecycle;
  assert.equal(state.correction,'recorded');assert.equal(state.latestReview.supersedesReviewId,first.reviewId);assert.equal(state.validation,'canonical_read_required');
  const rows=(await f.db.query('select review_source,reevaluation_of from public.learning_evidence_history order by observed_at,id')).rows;
  assert.equal(rows.length,3);assert.ok(rows.every(r=>r.reevaluation_of===null));assert.equal(rows[0].review_source,'self');
  assert.equal((await f.db.query('select count(*)::int n from codezero_private.detroid_review_requests')).rows[0].n,2);
 }finally{await f.db.close();}
});
test('three corrections in one transaction have strictly increasing event time; stale concurrent transitions lose',async()=>{
 const f=await fixture();try{
  await f.db.exec('begin');let expected=null;
  for(const requestId of [input.requestId,'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'])expected=(await f.review({...input,requestId,expected})).reviewId;
  await f.db.exec('commit');
  const {rows}=await f.db.query("select observed_at>lag(observed_at) over(order by observed_at,id) increasing from public.learning_evidence_history where review_source='admin'");
  assert.deepEqual(rows.map(r=>r.increasing),[null,true,true]);
  const competing=await Promise.allSettled(['cccccccc-cccc-4ccc-8ccc-cccccccccccc','dddddddd-dddd-4ddd-8ddd-dddddddddddd'].map(requestId=>f.review({...input,requestId,expected})));
  assert.equal(competing.filter(r=>r.status==='fulfilled').length,1);assert.match(competing.find(r=>r.status==='rejected').reason.message,/REVIEW_CONFLICT/);
 }finally{await f.db.close();}
});
test('revocation, removed admin role, self-review and ledger failure deny or roll back before exposing receipts',async()=>{
 const f=await fixture();try{
  await assert.rejects(f.selfReview(input),/FORBIDDEN/);
  await f.db.exec("reset role;create function public.fail_review_ledger() returns trigger language plpgsql as $$begin raise exception 'LEDGER_FIXTURE_FAILURE';end$$;create trigger fail_review_ledger before insert on codezero_private.detroid_review_requests for each row execute function public.fail_review_ledger();set role service_role");
  await assert.rejects(f.review(input),/REVIEW_UNAVAILABLE/);
  assert.equal((await f.db.query("select count(*)::int n from public.learning_evidence_history where review_source='admin'")).rows[0].n,0);
  await f.db.exec('reset role;drop trigger fail_review_ledger on codezero_private.detroid_review_requests;set role service_role');
  await f.review(input);
  await f.db.query('update public.profiles set role=$1 where id=$2',['learner',reviewer]);await assert.rejects(f.review(input),/FORBIDDEN/);
  await f.db.query('update public.profiles set role=$1 where id=$2',['admin',reviewer]);
  await f.db.exec(`reset role;delete from auth.sessions where id='${reviewerSession}';set role service_role`);await assert.rejects(f.review(input),/FORBIDDEN/);
  await f.db.exec('reset role;set role authenticated');await assert.rejects(f.db.query('select * from codezero_private.detroid_review_requests'),/permission denied/);
 }finally{await f.db.close();}
});
