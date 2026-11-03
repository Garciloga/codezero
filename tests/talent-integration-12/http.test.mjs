import test from 'node:test';
import assert from 'node:assert/strict';
import {integratedHttpFixture} from '../fixtures/talent-integrated-http.mjs';
import {users,ORG_A,ORG_B,uuid} from '../fixtures/talent-integrated.mjs';
import {readFileSync} from 'node:fs';
import {evidenceArtifact} from '../../lib/talent/simulations/evidence.ts';
import {contactHash} from '../../lib/talent/network/identity.ts';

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

test('actual sourcing and invitation handlers require the verified recipient and explicit consent before atomic enrollment',async()=>{
 const f=await integratedHttpFixture();
 try{
  await f.publish();const source=uuid(780),network=uuid(781);
  await f.db.query("insert into talent_network_sources(id,kind,name,origin,legal_basis,evidence,owner,approved,approved_by,expires_at) values($1,'manual_human','QA source','QA human','consent','QA permission',$2,true,$3,now()+interval '1 day')",[source,users.recruiterA,users.ownerA]);
  await f.db.query("insert into talent_network_candidates(id,display_name,email_hash,source,source_id,consents) values($1,'QA Invitee',$2,'manual_human',$3,$4)",[network,contactHash('ana@example.test'),source,[{purpose:'contact',basis:'consent',granted_at:new Date().toISOString(),expires_at:new Date(Date.now()+86400000).toISOString(),withdrawn_at:null,evidence:'Explicit QA contact consent'}]]);
  const token=await f.asUser(users.recruiterA,()=>f.source.integration.inviteNetwork(ORG_A,network,f.vacancy,crypto.randomUUID()));
  const form=(sharing=true)=>{const x=new FormData();x.set('token',token);x.set('decision','accept');x.set('processing','on');if(sharing)x.set('sharing','on');return x;};
  let r=await f.request('invitation',null,{method:'POST',form:form()});assert.equal(r.status,303);assert.match(r.headers.get('location'),/\/login\?next=/);
  r=await f.request('invitation',users.outsider,{method:'POST',form:form()});assert.match(r.headers.get('location'),/result=invalid/);
  r=await f.request('invitation',users.candidateA,{method:'POST',form:form(false)});assert.match(r.headers.get('location'),/result=invalid/);
  assert.equal((await f.db.query('select count(*)::int n from talent12_network_links')).rows[0].n,0);
  for(let i=0;i<2;i++){r=await f.request('invitation',users.candidateA,{method:'POST',form:form()});assert.equal(r.status,303);assert.equal(new URL(r.headers.get('location')).pathname,'/talent/candidate/'+ORG_A);}
  assert.equal((await f.db.query('select count(*)::int n from talent_applications where vacancy_id=$1',[f.vacancy])).rows[0].n,1);
  assert.equal((await f.db.query('select count(*)::int n from talent12_network_links')).rows[0].n,1);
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
