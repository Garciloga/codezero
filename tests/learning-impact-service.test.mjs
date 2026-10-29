import test from 'node:test';
import assert from 'node:assert/strict';
import {loadTs} from './helpers/load-typescript.mjs';
const {readAuthorizedLearningImpact}=loadTs('lib/future-modules/learning-impact-service.ts');
const actor={userId:'owner_1',authenticated:true};
const group=()=>Array.from({length:6},(_,i)=>({organizationId:'org_1',cohortId:'cohort_1',
  userId:'learner_'+i,baselineScore:50+i,followupScore:65+i,
  baselineVerified:true,followupVerified:true}));
const source=(rows=group())=>({organizationId:'org_1',cohortId:'cohort_1',
  sourceRevision:'verified_2026_10',readAt:'2026-10-28T20:00:00Z',
  source:'HUMAN_REVIEWED_PAIRED_ASSESSMENT',complete:true,
  cohortMemberCount:rows.length,observations:rows});
const deps=(over={})=>({
 membership:async(userId,organizationId)=>({userId,organizationId,active:true,role:'owner'}),
 approvedCohorts:async()=>['cohort_1'],
 loadFixedSnapshot:async()=>source(),...over,
});
test('returns paired measured change only, without personal data or causality',async()=>{
 const r=await readAuthorizedLearningImpact(actor,{organizationId:'org_1',cohortId:'cohort_1'},deps());
 assert.equal(r.ok,true);
 assert.equal(r.value.pairedParticipants,6);
 assert.equal(r.value.differencePercentagePoints,15);
 assert.equal(r.value.isFinancialROI,false);
 assert.equal(r.value.claimsCausality,false);
 assert.equal(r.value.source,'HUMAN_REVIEWED_PAIRED_ASSESSMENT');
 assert.equal('observations' in r.value,false);
 assert.equal('userIds' in r.value,false);
});
test('staff, impersonators and other organizations see indistinguishable NOT_AVAILABLE',async()=>{
 let called=0;
 const staff=await readAuthorizedLearningImpact(actor,{organizationId:'org_1',cohortId:'cohort_1'},
   deps({membership:async()=>({userId:'owner_1',organizationId:'org_1',active:true,role:'manager'}),
     loadFixedSnapshot:async()=>{called++;return source()}}));
 assert.equal(staff.reason,'NOT_AVAILABLE');assert.equal(called,0);
 const other=await readAuthorizedLearningImpact(actor,{organizationId:'org_1',cohortId:'cohort_1'},
   deps({membership:async()=>({userId:'someone_else',organizationId:'org_1',active:true,role:'owner'})}));
 assert.equal(other.reason,'NOT_AVAILABLE');
 const tenant=await readAuthorizedLearningImpact(actor,{organizationId:'org_1',cohortId:'cohort_1'},
   deps({membership:async()=>({userId:'owner_1',organizationId:'org_2',active:true,role:'owner'})}));
 assert.equal(tenant.reason,'NOT_AVAILABLE');
});
test('unapproved cohort and missing fixed reader fail closed',async()=>{
 assert.equal((await readAuthorizedLearningImpact(actor,{organizationId:'org_1',cohortId:'secret_1'},
   deps())).reason,'NOT_AVAILABLE');
 assert.equal((await readAuthorizedLearningImpact(actor,{organizationId:'org_1',cohortId:'cohort_1'},
   deps({loadFixedSnapshot:async()=>null}))).reason,'NOT_AVAILABLE');
});
test('no partial, overlapping or small cohort reporting',async()=>{
 for(const r of [
   source(group().slice(0,4)),
   {...source(),complete:false},
   {...source(),cohortMemberCount:7},
   {...source(),observations:[...group().slice(0,5),group()[0]]},
 ]){
   const x=await readAuthorizedLearningImpact(actor,{organizationId:'org_1',cohortId:'cohort_1'},
     deps({loadFixedSnapshot:async()=>r}));
   assert.equal(x.reason,'NOT_AVAILABLE');
 }
});
test('rejects unverifiable scores and tenant switching',async()=>{
 const rows=group();rows[0].baselineVerified=false;
 assert.equal((await readAuthorizedLearningImpact(actor,{organizationId:'org_1',cohortId:'cohort_1'},
   deps({loadFixedSnapshot:async()=>source(rows)}))).ok,true);
 // At least five remaining verified pairs. Four is suppressed.
 rows[1].followupVerified=false;
 assert.equal((await readAuthorizedLearningImpact(actor,{organizationId:'org_1',cohortId:'cohort_1'},
   deps({loadFixedSnapshot:async()=>source(rows)}))).reason,'NOT_AVAILABLE');
 const other=group();other[0].organizationId='org_2';
 assert.equal((await readAuthorizedLearningImpact(actor,{organizationId:'org_1',cohortId:'cohort_1'},
   deps({loadFixedSnapshot:async()=>source(other)}))).reason,'NOT_AVAILABLE');
});
test('tampered source metadata and database failures remain unavailable',async()=>{
 for(const bad of [{source:'SIMULATED'}, {sourceRevision:''}, {readAt:'bad'}, {organizationId:'org_2'}]){
  const v=await readAuthorizedLearningImpact(actor,{organizationId:'org_1',cohortId:'cohort_1'},
    deps({loadFixedSnapshot:async()=>({...source(),...bad})}));
  assert.equal(v.reason,'NOT_AVAILABLE');
 }
 assert.equal((await readAuthorizedLearningImpact(actor,{organizationId:'org_1',cohortId:'cohort_1'},
   deps({approvedCohorts:async()=>{throw Error('database secrets')}}))).reason,'NOT_AVAILABLE');
});
