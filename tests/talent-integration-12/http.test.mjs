import test from 'node:test';
import assert from 'node:assert/strict';
import {integratedHttpFixture} from '../fixtures/talent-integrated-http.mjs';
import {users,ORG_A,ORG_B,uuid} from '../fixtures/talent-integrated.mjs';
import {readFileSync} from 'node:fs';
import {evidenceArtifact} from '../../lib/talent/simulations/evidence.ts';

test('actual candidate routes apply, CAS-withdraw and deny foreign users against all schemas',async()=>{
 const f=await integratedHttpFixture();
 try{
  await f.publish();
  let r=await f.request('candidate',users.candidateA);assert.equal(r.status,200);let data=await r.json();assert.equal(data.vacancies.length,1);assert.equal(data.offersEnabled,true);
  const apply=new FormData();apply.set('operation','apply');apply.set('payload',JSON.stringify({vacancy_id:f.vacancy,processing:true,sharing:true}));
  r=await f.request('candidate',users.candidateA,{method:'POST',form:apply});assert.equal(r.status,200,await r.text());
  r=await f.request('candidate',users.candidateA);data=await r.json();const a=data.applications.find(x=>x.vacancy_id===f.vacancy);assert.equal(a.version,1);
  const command={id:a.id,expectedVersion:a.version,requestId:crypto.randomUUID()};
  const withdraw=()=>{const form=new FormData();form.set('operation','withdraw');form.set('payload',JSON.stringify(command));return form;};
  r=await f.request('candidate',users.candidateB,{method:'POST',org:ORG_A,form:withdraw()});assert.notEqual(r.status,200);
  for(let i=0;i<2;i++){r=await f.request('candidate',users.candidateA,{method:'POST',form:withdraw()});assert.equal(r.status,200,await r.text());}
  r=await f.request('candidate',users.candidateA,{method:'POST',form:withdraw(),origin:'https://foreign.invalid'});assert.equal(r.status,403);
 }finally{await f.close();}
});

test('Evidence Room consumes existing 06 adapter and hides it immediately after consent revocation',async()=>{
 const f=await integratedHttpFixture();
 try{
  await f.publish();const app=(await f.as(users.candidateA,'select talent_candidate_apply_v1($1,$2,$3) id',[ORG_A,uuid(121),f.vacancy])).rows[0].id;
  await f.as(users.candidateA,"insert into talent_consents(organization_id,candidate_id,purpose,granted,policy_version,recorded_by) values($1,$2,'assessments',true,'qa',$3)",[ORG_A,uuid(121),users.candidateA]);
  const run=await f.asUser(users.recruiterA,()=>f.source.assessment.startOfficial(ORG_A,app,'customer_support'));
  const fixture=JSON.parse(readFileSync('tests/fixtures/talent-07/simulation-06.json','utf8'));
  const simulation=fixture.simulation,review=fixture.review??{reviewerId:users.recruiterA,rationale:'Human review',adjustments:{}};
  simulation.id=uuid(760);simulation.attempt.attemptId=uuid(760);review.reviewerId=users.recruiterA;
  const artifact=evidenceArtifact(simulation,review,ORG_A,app);
  await f.as(users.recruiterA,'insert into talent_assessments(id,organization_id,application_id,author_id,competency,score,notes) values($1,$2,$3,$4,$5,$6,$7)',[simulation.id,ORG_A,app,users.recruiterA,'simulation',80,artifact.notes]);
  let room=await f.asUser(users.recruiterA,()=>f.source.assessment.dossier(ORG_A,run));
  assert.equal(room.simulationEvidence.length,1);assert.equal(room.simulationEvidence[0].synthetic,true);assert.ok(!JSON.stringify(room.simulationEvidence).includes('transcript'));
  await f.as(users.candidateA,"insert into talent_consents(organization_id,candidate_id,purpose,granted,policy_version,recorded_by) values($1,$2,'assessments',false,'qa',$3)",[ORG_A,uuid(121),users.candidateA]);
  room=await f.asUser(users.recruiterA,()=>f.source.assessment.dossier(ORG_A,run));assert.equal(room.simulationEvidence.length,0);
  await assert.rejects(f.asUser(users.ownerB,()=>f.source.assessment.dossier(ORG_A,run)),/TALENT_FORBIDDEN|TALENT_NOT_FOUND/);
 }finally{await f.close();}
});
