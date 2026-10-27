import test from 'node:test';
import assert from 'node:assert/strict';
import {reviewDatabase,dispatchClient,learnerSession,reviewerSession} from './helpers/detroid-f2-review-db.mjs';
import {owner,reviewer} from './helpers/detroid-academic-db.mjs';
import {loadTs} from './helpers/load-typescript.mjs';
import {attemptService} from '../lib/detroid/attempt-service.ts';
import {FIRST_CHAPTER} from '../lib/detroid/campaign.ts';
const {sessionBoundDetroidClient}=loadTs('lib/detroid/session-client.ts');
const {supabaseAttemptRepository,personalAttemptAccess}=loadTs('lib/detroid/supabase-attempt-repository.ts');
const {supabaseAcademicEvidence}=loadTs('lib/detroid/supabase-academic-evidence.ts');
const {supabaseDetroidHumanReview}=loadTs('lib/detroid/human-review.ts');
const submission='77777777-7777-4777-8777-777777777777';
test('existing academic POST upgrades legacy Detroid forms idempotently; other academic activities retain their path',async()=>{
 const db=await reviewDatabase();try{
  const bound=(actor,sessionId)=>sessionBoundDetroidClient(dispatchClient(db,actor,sessionId),{actorId:actor,sessionId});
  const c=bound(owner,learnerSession),actor={id:owner,active:true};
  const s=attemptService({repository:supabaseAttemptRepository(c,owner),access:personalAttemptAccess,scenario:async()=>FIRST_CHAPTER,submitEvidence:supabaseAcademicEvidence(c)});
  await s.start(actor,{id:'http-review',organizationId:null,scenarioId:FIRST_CHAPTER.id,scenarioVersion:1,company:'Faro'});
  for(const [i,[node,choice]]of [['request','promise'],['commitment','check'],['review','recover']].entries())await s.submit(actor,'http-review',i,{requestId:'r'+i,node,choice,reason:'Verifico datos, capacidad y responsabilidades antes de actuar.',confidence:70,assistance:'independent'});
  await s.submitEvidence(actor,'http-review',3,{requestId:submission,draft:'Mi propuesta distingue hechos e hipótesis. Confirmaré objetivos y capacidad antes de asumir fechas, registraré responsables y riesgos y verificaré resultados con las personas involucradas.',assistance:'guided'});
  let key='detroid-cs-am-renewal-adoption',signed=true,allowed=true,legacyCalls=0;const notices=[];
  const admin={from(table){const result=table==='learning_practice_submissions'?{id:submission,user_id:owner,organization_id:null,activity_id:1}:table==='learning_activity_catalog'?{competencies:['diagnosis','planning','communication'],content_key:key}:null;
   const q={select:()=>q,eq:()=>q,single:async()=>({data:result,error:null}),maybeSingle:async()=>({data:result,error:null})};return q;},async rpc(){legacyCalls++;return {data:'legacy-review',error:null};}};
  const review=supabaseDetroidHumanReview(bound(reviewer,reviewerSession),reviewer);
  const {POST}=loadTs('app/api/role-training/review/route.ts',{
   '../../../../lib/role-training-server':{roleTrainingEnabled:()=>true,roleTrainingSession:async()=>signed?{user:{id:reviewer},profile:{role:'admin'},supabase:admin}:null},
   '../../../../lib/admin':{createAdminSupabase:()=>admin},
   '../../../../lib/detroid/server':{detroidEnabled:()=>true,detroidReviewerSession:async()=>({actor:{id:reviewer,active:true},review})},
   '../../../../lib/notification-email-server':{queueNotificationEmail:async(...args)=>notices.push(args)},
   '../../../../lib/rate-limit':{consumeRateLimit:async()=>({allowed})},
  });
  function form(){const f=new FormData();for(const [k,v]of Object.entries({submission_id:submission,expected:'',score_diagnosis:'3',score_planning:'3',score_communication:'3',feedback:'La propuesta distingue hechos e hipótesis e identifica responsables y un criterio verificable del resultado.',assistance:'independent'}))f.set(k,v);return f;}
  const post=(f=form(),origin='https://qa.example.test')=>POST(new Request('https://qa.example.test/api/role-training/review',{method:'POST',headers:{origin},body:f}));
  const first=await post();assert.equal(first.status,303);assert.equal(first.headers.get('cache-control'),'private, no-store');assert.equal((await post()).status,303);
  assert.equal(legacyCalls,0);assert.equal((await db.query('select count(*)::int n from codezero_private.detroid_review_requests')).rows[0].n,1);
  assert.equal(notices[0][2],notices[1][2]); // Existing deduplication key; no real messages sent.
  const changed=form();changed.set('score_diagnosis','2');assert.equal((await post(changed)).status,409);
  const forged=form();forged.set('ownerId',owner);assert.equal((await post(forged)).status,400);
  signed=false;assert.equal((await post()).status,401);signed=true;
  allowed=false;assert.equal((await post()).status,429);allowed=true;
  assert.equal((await post(form(),'https://foreign.example.test')).status,403);
  await db.exec(`reset role;delete from auth.sessions where id='${reviewerSession}';set role service_role`);assert.equal((await post()).status,403);
  key='other-academic-deliverable';assert.equal((await post()).status,303);assert.equal(legacyCalls,1);
 }finally{await db.close();}
});
