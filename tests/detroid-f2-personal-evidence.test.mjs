import test from 'node:test';
import assert from 'node:assert/strict';
import {academicDatabase,owner,reviewer} from './helpers/detroid-academic-db.mjs';
import {loadTs} from './helpers/load-typescript.mjs';
import {attemptService} from '../lib/detroid/attempt-service.ts';
import {FIRST_CHAPTER} from '../lib/detroid/campaign.ts';
import {FIRST_CHAPTER_EVIDENCE_MAPPING} from '../lib/detroid/evidence-mapping.ts';
const {readPersonalEvidencePage}=loadTs('lib/detroid/personal-evidence-reader.ts',{'./server':{}});
const {supabaseAttemptRepository,personalAttemptAccess,supabaseAttemptLister}=loadTs('lib/detroid/supabase-attempt-repository.ts');
const {supabaseAcademicEvidence,supabaseAcademicEvidenceReader}=loadTs('lib/detroid/supabase-academic-evidence.ts');
const actor={id:owner,active:true};
function service(db){
 const c={async rpc(name,a){
  const ops={detroid_attempt_store:['select public.detroid_attempt_store($1,$2,$3,$4,$5) result',[a.p_actor,a.p_action,a.p_id,a.p_expected,a.p_attempt]],list_detroid_attempts:['select public.list_detroid_attempts($1,$2,$3) result',[a.p_actor,a.p_before_at,a.p_before_id]],read_detroid_case_evidence:['select public.read_detroid_case_evidence($1,$2) result',[a.p_actor,a.p_attempt]],submit_detroid_case_evidence:['select public.submit_detroid_case_evidence($1,$2,$3,$4,$5,$6) result',[a.p_actor,a.p_attempt,a.p_expected,a.p_request,a.p_draft,a.p_assistance]]};
  try{const [sql,args]=ops[name];return {data:(await db.query(sql,args)).rows[0].result,error:null};}catch(e){return {data:null,error:{code:e.code,message:e.message}};}
 }};
 return attemptService({repository:supabaseAttemptRepository(c,owner),access:personalAttemptAccess,scenario:async()=>FIRST_CHAPTER,listAttempts:supabaseAttemptLister(c),evidenceMapping:async()=>FIRST_CHAPTER_EVIDENCE_MAPPING,readEvidence:supabaseAcademicEvidenceReader(c),submitEvidence:supabaseAcademicEvidence(c)});
}
async function start(s,id,finish=true){
 await s.start(actor,{id,organizationId:null,scenarioId:FIRST_CHAPTER.id,scenarioVersion:1,company:'Faro'});
 if(finish)for(const [i,[node,choice]]of [['request','promise'],['commitment','check'],['review','recover']].entries())await s.submit(actor,id,i,{node,choice,requestId:`r${i}`,reason:'Verifico los riesgos y la capacidad antes de actuar.',confidence:70,assistance:'independent'});
}
test('F4 private reader returns pending practice provenance, preserves case family and excludes reviewed canonical evidence',async()=>{
 const db=await academicDatabase();try{
  const s=service(db);await start(s,'first');await start(s,'repeated');await start(s,'reviewed');await start(s,'unfinished',false);
  const request='77777777-7777-4777-8777-777777777777';
  await s.submitEvidence(actor,'reviewed',3,{requestId:request,draft:'Mi propuesta distingue hechos e hipótesis. Verificaré los objetivos y la capacidad antes de asumir fechas, registraré responsables y riesgos, y comprobaré el resultado acordado con el cliente.',assistance:'guided'});
  await db.query('select public.review_training_practice($1,$2,$3,$4,$5,$6,$7,$8,$9)',[reviewer,request,{diagnosis:3,planning:3,communication:3},'La propuesta indica riesgos, responsables y una comprobación adecuada del resultado.',[],null,'independent',null,'approve']);
  const page=await readPersonalEvidencePage(s,actor);
  assert.equal(page.entries.length,2);assert.equal(page.grantsValidatedCompetency,false);assert.equal(page.grantsCertificate,false);
  assert.deepEqual(page.context,{kind:'personal',organizationId:null});
  assert.equal(new Set(page.entries.flatMap(e=>e.proposal.candidates.map(c=>c.independentKey))).size,1);
  assert.ok(page.entries.every(e=>e.proposal.candidates.every(c=>c.validatedLevel===null&&c.observedAt===null)));
  let count=0;const guarded={...s,attempts:async(...args)=>{
   if(++count===2)await db.query('update public.profiles set status=$1 where id=$2',['inactive',owner]);
   return s.attempts(...args);
  }};
  await assert.rejects(readPersonalEvidencePage(guarded,actor),/FORBIDDEN/);
 }finally{await db.close();}
});
test('empty provisional page retains cursor; stale source revisions fail rather than returning partial evidence',async()=>{
 const db=await academicDatabase();try{
  const s=service(db);await start(s,'old-finished');
  for(let i=0;i<10;i++)await start(s,'new-'+i,false);
  const first=await readPersonalEvidencePage(s,actor);assert.equal(first.entries.length,0);assert.ok(first.nextCursor);
  const next=await readPersonalEvidencePage(s,actor,first.nextCursor);assert.equal(next.entries.length,1);assert.equal(next.entries[0].proposal.attemptId,'old-finished');
  const racing={...s,attempts:async(...args)=>{
   const page=await s.attempts(...args);await s.rename(actor,'old-finished',3,'Nueva');return page;
  }};
  await assert.rejects(readPersonalEvidencePage(racing,actor,first.nextCursor),/REVISION_CONFLICT/);
 }finally{await db.close();}
});
