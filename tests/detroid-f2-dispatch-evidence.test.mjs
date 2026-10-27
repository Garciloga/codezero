import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {academicDatabase,owner} from './helpers/detroid-academic-db.mjs';
import {loadTs} from './helpers/load-typescript.mjs';
import {attemptService} from '../lib/detroid/attempt-service.ts';
import {FIRST_CHAPTER} from '../lib/detroid/campaign.ts';
const {sessionBoundDetroidClient}=loadTs('lib/detroid/session-client.ts');
const {supabaseAttemptRepository,personalAttemptAccess,supabaseAttemptLister}=loadTs('lib/detroid/supabase-attempt-repository.ts');
const {supabaseAcademicEvidence,supabaseAcademicEvidenceReader,supabaseAcademicFeedbackReader}=loadTs('lib/detroid/supabase-academic-evidence.ts');
const sessionId='66666666-6666-4666-8666-666666666666';
test('session dispatcher preserves academic submission/read/feedback contracts and rejects retry after revocation',async()=>{
 const db=await academicDatabase();try{
  await db.exec(`reset role;
   create table auth.users(id uuid primary key,deleted_at timestamptz,banned_until timestamptz);
   create table auth.sessions(id uuid primary key,user_id uuid,not_after timestamptz);
   insert into auth.users(id) values('${owner}');insert into auth.sessions values('${sessionId}','${owner}',null);`);
  await db.exec(await readFile(new URL('../supabase/local_qa_drafts/detroid_session_dispatch.DRAFT.sql',import.meta.url),'utf8'));
  await db.exec('set role service_role');
  const c=sessionBoundDetroidClient({async rpc(name,args){
   assert.equal(name,'detroid_session_dispatch');
   try{return {data:(await db.query('select public.detroid_session_dispatch($1,$2,$3,$4) result',[args.p_actor,args.p_session,args.p_operation,args.p_args])).rows[0].result,error:null};}
   catch(error){return {data:null,error:{code:error.code,message:error.message}};}
  }},{actorId:owner,sessionId});
  const actor={id:owner,active:true},service=attemptService({repository:supabaseAttemptRepository(c,owner),access:personalAttemptAccess,scenario:async()=>FIRST_CHAPTER,listAttempts:supabaseAttemptLister(c),submitEvidence:supabaseAcademicEvidence(c),readEvidence:supabaseAcademicEvidenceReader(c),readFeedback:supabaseAcademicFeedbackReader(c)});
  await service.start(actor,{id:'session-evidence',organizationId:null,scenarioId:FIRST_CHAPTER.id,scenarioVersion:1,company:'Faro'});
  for(const [i,[node,choice]] of [['request','promise'],['commitment','check'],['review','recover']].entries())await service.submit(actor,'session-evidence',i,{requestId:`r${i}`,node,choice,reason:'Verifico los datos y compromisos antes de decidir.',confidence:70,assistance:'independent'});
  const input={requestId:'77777777-7777-4777-8777-777777777777',draft:'La propuesta distingue los hechos y las hipótesis. Confirmaré la capacidad y los objetivos antes de comprometer fechas. Registraré responsables, riesgos y una próxima comprobación del resultado.',assistance:'guided'};
  const receipt=await service.submitEvidence(actor,'session-evidence',3,input);
  assert.deepEqual((await service.submission(actor,'session-evidence')).receipt,receipt);
  assert.equal((await service.feedback(actor,'session-evidence')).feedback.reviews.length,0);
  assert.equal((await service.attempts(actor)).attempts.length,1);
  await db.exec(`reset role;delete from auth.sessions where id='${sessionId}';set role service_role`);
  await assert.rejects(service.submitEvidence(actor,'session-evidence',3,input),/FORBIDDEN/);
  await assert.rejects(service.attempts(actor),/FORBIDDEN/);
  assert.equal((await db.query('select count(*)::int n from public.learning_practice_submissions')).rows[0].n,1);
 }finally{await db.close();}
});
