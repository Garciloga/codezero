import test from 'node:test';
import assert from 'node:assert/strict';
import {attemptService} from '../lib/detroid/attempt-service.ts';
import {FIRST_CHAPTER} from '../lib/detroid/campaign.ts';
import {academicDatabase,owner} from './helpers/detroid-academic-db.mjs';
import {loadTs} from './helpers/load-typescript.mjs';
const {supabaseAttemptRepository,personalAttemptAccess}=loadTs('lib/detroid/supabase-attempt-repository.ts');
const {supabaseAcademicEvidence,supabaseAcademicEvidenceReader}=loadTs('lib/detroid/supabase-academic-evidence.ts');
const actor={id:owner,active:true};
const initial={id:'retry',organizationId:null,scenarioId:FIRST_CHAPTER.id,scenarioVersion:1,company:'Faro'};
function client(db){return {async rpc(name,a){
 const ops={detroid_attempt_store:['select public.detroid_attempt_store($1,$2,$3,$4,$5) result',[a.p_actor,a.p_action,a.p_id,a.p_expected,a.p_attempt]],
  read_detroid_case_evidence:['select public.read_detroid_case_evidence($1,$2) result',[a.p_actor,a.p_attempt]],
  submit_detroid_case_evidence:['select public.submit_detroid_case_evidence($1,$2,$3,$4,$5,$6) result',[a.p_actor,a.p_attempt,a.p_expected,a.p_request,a.p_draft,a.p_assistance]]};
 try{const [sql,args]=ops[name];return {data:(await db.query(sql,args)).rows[0].result,error:null};}catch(e){return {data:null,error:{code:e.code,message:e.message}};}
}};}
function service(db){const c=client(db);return attemptService({repository:supabaseAttemptRepository(c,owner),access:personalAttemptAccess,scenario:async()=>FIRST_CHAPTER,submitEvidence:supabaseAcademicEvidence(c),readEvidence:supabaseAcademicEvidenceReader(c)});}
test('lost start response returns same initial record; changed identity/payload/history is never overwritten',async()=>{
 const db=await academicDatabase();try{
  const s=service(db),first=await s.start(actor,initial);
  assert.deepEqual(await service(db).start(actor,initial),first);
  await assert.rejects(s.start(actor,{...initial,company:'Otra'}),/ATTEMPT_EXISTS/);
  await s.rename(actor,initial.id,0,'Nueva');
  await assert.rejects(s.start(actor,initial),/ATTEMPT_EXISTS/);
  assert.equal((await db.query('select count(*)::int n from codezero_private.detroid_attempts')).rows[0].n,1);
 }finally{await db.close();}
});
test('lost evidence response survives an independent later rename while changed retry payload conflicts',async()=>{
 const db=await academicDatabase();try{
  const s=service(db);await s.start(actor,initial);
  for(const [i,[node,choice]] of [['request','promise'],['commitment','check'],['review','recover']].entries())await s.submit(actor,initial.id,i,{node,choice,requestId:`r${i}`,reason:'Reviso los riesgos, hechos y compromisos antes de actuar.',confidence:70,assistance:'independent'});
  const input={requestId:'55555555-5555-4555-8555-555555555555',draft:'La propuesta distingue hechos e hipótesis. Verificaré objetivos y capacidad con las personas responsables antes de confirmar un compromiso. Registraré los riesgos y una comprobación de los resultados.',assistance:'guided'};
  const receipt=await s.submitEvidence(actor,initial.id,3,input);
  await service(db).rename(actor,initial.id,3,'Nueva');
  assert.deepEqual(await service(db).submitEvidence(actor,initial.id,3,input),receipt);
  await assert.rejects(s.submitEvidence(actor,initial.id,3,{...input,draft:input.draft+' Cambio.'}),/REQUEST_CONFLICT/);
  await assert.rejects(s.submitEvidence(actor,initial.id,2,input),/REVISION_CONFLICT/);
  assert.equal((await db.query('select count(*)::int n from public.learning_practice_submissions')).rows[0].n,1);
 }finally{await db.close();}
});
