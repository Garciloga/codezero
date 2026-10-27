import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {academicDatabase,owner,reviewer,outsider} from './helpers/detroid-academic-db.mjs';
import {loadTs} from './helpers/load-typescript.mjs';
import {attemptService} from '../lib/detroid/attempt-service.ts';
import {FIRST_CHAPTER} from '../lib/detroid/campaign.ts';
import {validAcademicLifecycle} from '../lib/detroid/academic-lifecycle.ts';
const {sessionBoundDetroidClient}=loadTs('lib/detroid/session-client.ts');
const {supabaseAttemptRepository,personalAttemptAccess}=loadTs('lib/detroid/supabase-attempt-repository.ts');
const {supabaseAcademicLifecycleReader,supabaseAcademicEvidence}=loadTs('lib/detroid/supabase-academic-evidence.ts');
const sessionId='66666666-6666-4666-8666-666666666666',submissionId='77777777-7777-4777-8777-777777777777';
test('lifecycle separates practice, delivery, review and unlinked correction without awarding a competency',async()=>{
 const db=await academicDatabase();try{
  await db.exec(`reset role;create table auth.users(id uuid primary key,deleted_at timestamptz,banned_until timestamptz);
   create table auth.sessions(id uuid primary key,user_id uuid,not_after timestamptz);
   insert into auth.users(id) values('${owner}');insert into auth.sessions values('${sessionId}','${owner}',null);`);
  for(const file of ['detroid_academic_lifecycle','detroid_session_dispatch'])await db.exec(await readFile(new URL(`../supabase/local_qa_drafts/${file}.DRAFT.sql`,import.meta.url),'utf8'));
  await db.exec('set role service_role');
  const c=sessionBoundDetroidClient({async rpc(_name,args){
   try{return {data:(await db.query('select public.detroid_session_dispatch($1,$2,$3,$4) result',[args.p_actor,args.p_session,args.p_operation,args.p_args])).rows[0].result,error:null};}
   catch(error){return {data:null,error:{code:error.code,message:error.message}};}
  }},{actorId:owner,sessionId});
  const actor={id:owner,active:true},service=attemptService({repository:supabaseAttemptRepository(c,owner),access:personalAttemptAccess,scenario:async()=>FIRST_CHAPTER,submitEvidence:supabaseAcademicEvidence(c),readLifecycle:supabaseAcademicLifecycleReader(c)});
  await service.start(actor,{id:'lifecycle',organizationId:null,scenarioId:FIRST_CHAPTER.id,scenarioVersion:1,company:'Faro'});
  const initial=await service.lifecycle(actor,'lifecycle');assert.equal(initial.practice,'in_progress');assert.equal(initial.lifecycle.delivery,'not_submitted');
  for(const [i,[node,choice]]of [['request','promise'],['commitment','check'],['review','recover']].entries())await service.submit(actor,'lifecycle',i,{node,choice,requestId:`r${i}`,reason:'Verifico la capacidad y los riesgos antes del compromiso.',confidence:70,assistance:'independent'});
  assert.equal((await service.lifecycle(actor,'lifecycle')).practice,'finished');
  await service.submitEvidence(actor,'lifecycle',3,{requestId:submissionId,draft:'Esta propuesta distingue los hechos y las hipótesis. Confirmaré objetivos y capacidad antes de fijar fechas, registraré responsables y riesgos, y comprobaré el resultado con las personas involucradas.',assistance:'guided'});
  assert.equal((await service.lifecycle(actor,'lifecycle')).lifecycle.review,'pending');
  const review=async expected=>(await db.query('select public.review_training_practice($1,$2,$3,$4,$5,$6,$7,$8,$9) id',[reviewer,submissionId,{diagnosis:3,planning:3,communication:3},'La propuesta distingue hechos de riesgos y especifica cómo verificar responsables y resultados.',[],expected,'independent',null,'approve'])).rows[0].id;
  const first=await review(null);const reviewed=(await service.lifecycle(actor,'lifecycle')).lifecycle;
  assert.equal(reviewed.review,'completed');assert.equal(reviewed.correction,'none');assert.equal(reviewed.validation,'canonical_read_required');
  const second=await review(first);
  assert.equal((await service.lifecycle(actor,'lifecycle')).lifecycle.correction,'unknown');
  // Simulate a future explicit correction link; legacy RPC does not write it.
  await db.query('update public.learning_evidence_history set reevaluation_of=$1 where id=$2',[first,second]);
  const linked=(await service.lifecycle(actor,'lifecycle')).lifecycle;assert.equal(linked.correction,'recorded');
  assert.equal(validAcademicLifecycle(linked,'lifecycle'),true);
  for(const patch of [{validation:'validated'},{sourceRevision:99},{review:'pending'},{ownerId:owner}])assert.equal(validAcademicLifecycle({...linked,...patch},'lifecycle'),false);
  for(const key of ['feedback','competency_scores','reviewed_by','draft'])assert.equal(JSON.stringify(linked).includes(key),false);
  const source=(await db.query('select public.detroid_attempt_store($1,$2,$3) result',[owner,'read','lifecycle'])).rows[0].result.attempt;
  await db.query('update codezero_private.detroid_attempts set revision=revision+1 where id=$1',['lifecycle']);
  await assert.rejects(supabaseAcademicLifecycleReader(c)(actor,source),/REVISION_CONFLICT/);
  await db.query('update codezero_private.detroid_attempts set owner_id=$1 where id=$2',[outsider,'lifecycle']);
  await assert.rejects(service.lifecycle(actor,'lifecycle'),/NOT_FOUND/);
  await db.exec('reset role;set role authenticated');
  await assert.rejects(db.query('select public.read_detroid_academic_lifecycle($1,$2)',[owner,'lifecycle']),/permission denied/);
 }finally{await db.close();}
});
