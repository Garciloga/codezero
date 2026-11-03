import {test} from 'node:test';
import assert from 'node:assert/strict';
import {operations} from '../lib/talent/operations/service.ts';
import {parseDraft, parseArchitect, hasPublicationAuthorization, operationalRole} from '../lib/talent/operations/domain.ts';
import {TalentError, isTalentFeatureEnabled} from '../lib/talent/core/index.ts';

const id=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const scope={organizationId:id(1),clientId:id(2)}, actor=id(3), vacancyId=id(4), candidateId=id(5), appId=id(6);
const draft={title:'Customer Support',openings:1,salary_min_cents:null,salary_max_cents:null,currency:'MXN'};
const vacancy={...draft,id:vacancyId,organization_id:scope.organizationId,client_id:scope.clientId,status:'draft',version:1};
const application={id:appId,organization_id:scope.organizationId,vacancy_id:vacancyId,candidate_id:candidateId,stage:'sourced',version:1};
const ok=data=>({data,error:null});
function harness(overrides={}) {
  const calls=[];
  const repository={
    client:async s=>{calls.push(['client',s]);return ok({id:scope.clientId,status:'active'});},
    vacancy:async(s,id)=>{calls.push(['vacancy',s,id]);return ok(vacancy);},
    candidate:async(org,id)=>{calls.push(['candidate',org,id]);return ok({id:candidateId});},
    application:async(org,id)=>{calls.push(['application',org,id]);return ok(application);},
    insertDraft:async(s,a,d)=>{calls.push(['insertDraft',s,a,d]);return ok(vacancy);},
    updateDraft:async(s,id,v,d)=>{calls.push(['updateDraft',s,id,v,d]);return ok({...vacancy,...d,version:v+1});},
    insertApplication:async(s,a,v,c)=>{calls.push(['insertApplication',s,a,v,c]);return ok(application);},
    ...overrides.repository,
  };
  const service=operations({repository,
    authorize:overrides.authorize??(async(org,permission)=>{calls.push(['authorize',org,permission]);return {userId:actor};}),
    move:overrides.move??(async(org,input)=>{calls.push(['move',org,input]);return {...application,replay:true};}),
  });
  return {service,calls};
}
const rejects=(fn,code)=>assert.rejects(fn,e=>e instanceof TalentError&&e.code===code);
test('draft input rejects ownership/status injection, fractional seats, unsafe cents and reversed salary',()=>{
  for(const input of [{...draft,status:'open'},{...draft,organization_id:id(9)},{...draft,openings:1.5},
    {...draft,salary_min_cents:Number.MAX_SAFE_INTEGER+1},{...draft,salary_min_cents:20,salary_max_cents:10}])
    assert.throws(()=>parseDraft(input),{code:'TALENT_INVALID_INPUT'});
});
test('architect requires observable criteria and bounded, distinct entries in all four sections',()=>{
  const spec={requirements:['Experiencia'],competencies:['Comunicación'],responsibilities:['Atender'],observableCriteria:['Confirma comprensión']};
  assert.deepEqual(parseArchitect(spec),spec);
  assert.throws(()=>parseArchitect({...spec,observableCriteria:[]}));
  assert.throws(()=>parseArchitect({...spec,competencies:['x','x']}));
  assert.throws(()=>parseArchitect({...spec,extra:'untrusted'}));
});
test('draft uses verified actor and client context; edit returns incremented version',async()=>{
  const {service,calls}=harness();
  await service.createDraft(scope,draft);
  assert.deepEqual(calls.at(-1),['insertDraft',scope,actor,draft]);
  const edited=await service.editDraft(scope,vacancyId,1,{...draft,title:'Support Lead'});
  assert.equal(edited.version,2);
});
test('edit refuses stale version, concurrent lost update and published vacancy',async()=>{
  await rejects(()=>harness().service.editDraft(scope,vacancyId,2,draft),'TALENT_VERSION_CONFLICT');
  await rejects(()=>harness({repository:{updateDraft:async()=>ok(null)}}).service.editDraft(scope,vacancyId,1,draft),'TALENT_VERSION_CONFLICT');
  await rejects(()=>harness({repository:{vacancy:async()=>ok({...vacancy,status:'open'})}}).service.editDraft(scope,vacancyId,1,draft),'TALENT_INVALID_TRANSITION');
});
test('cross-organization and cross-client vacancy results fail closed before writes or moves',async()=>{
  for(const row of [{...vacancy,organization_id:id(10)},{...vacancy,client_id:id(10)}]) {
    const {service,calls}=harness({repository:{vacancy:async()=>ok(row)}});
    await rejects(()=>service.editDraft(scope,vacancyId,1,draft),'TALENT_NOT_FOUND');
    assert.ok(!calls.some(c=>c[0]==='updateDraft'));
  }
});
test('application uses existing candidate/vacancy, never creates identity or consent',async()=>{
  const {service,calls}=harness({repository:{vacancy:async()=>ok({...vacancy,status:'open'})}});
  await service.apply(scope,vacancyId,candidateId);
  assert.deepEqual(calls.at(-1),['insertApplication',scope,actor,vacancyId,candidateId]);
  await rejects(()=>harness({repository:{candidate:async()=>ok(null)}}).service.apply(scope,vacancyId,candidateId),'TALENT_NOT_FOUND');
  await rejects(()=>harness().service.apply(scope,vacancyId,candidateId),'TALENT_INVALID_TRANSITION');
});
test('duplicate application maps unique violation without leaking SQL',async()=>{
  const {service}=harness({repository:{vacancy:async()=>ok({...vacancy,status:'open'}),
    insertApplication:async()=>({data:null,error:{code:'23505',message:'private SQL details'}})}});
  await rejects(()=>service.apply(scope,vacancyId,candidateId),'TALENT_IDEMPOTENCY_CONFLICT');
});
test('stage retry preserves original request ID and version for shared RPC replay',async()=>{
  const {service,calls}=harness();
  const input={applicationId:appId,expectedVersion:1,toStage:'screening',requestId:id(7)};
  assert.equal((await service.move(scope,input)).replay,true);
  assert.deepEqual(calls.at(-1),['move',scope.organizationId,input]);
  assert.equal((await service.move(scope,input)).replay,true);
});
test('shared RPC version and idempotency conflicts propagate',async()=>{
  for(const code of ['TALENT_VERSION_CONFLICT','TALENT_IDEMPOTENCY_CONFLICT','TALENT_INVALID_TRANSITION']) {
    const {service}=harness({move:async()=>{throw new TalentError(code);}});
    await rejects(()=>service.move(scope,{applicationId:appId,expectedVersion:1,toStage:'screening',requestId:id(7)}),code);
  }
});
test('authorization revocation/flags stop all repository access',async()=>{
  for(const code of ['TALENT_FORBIDDEN','TALENT_DISABLED']) {
    const {service,calls}=harness({authorize:async()=>{throw new TalentError(code);}});
    await rejects(()=>service.createDraft(scope,draft),code); assert.equal(calls.length,0);
  }
  assert.equal(isTalentFeatureEnabled('talent.pipeline',{},[]),false);
  assert.equal(operationalRole('hiring_manager'),null);
  assert.equal(operationalRole('candidate'),null);
  assert.equal(operationalRole('recruiter'),'recruiter');
  assert.equal(operationalRole(null),null);
});
test('publication is disabled even for authorized writer until database authorization contract exists',async()=>{
  const {service,calls}=harness();
  await rejects(()=>service.publish(scope,vacancyId),'TALENT_DISABLED');
  assert.ok(!calls.some(c=>['updateDraft','move'].includes(c[0])));
});
test('publication policy rejects missing, revoked, future, wrong client and stale approvals',()=>{
  const approval={organization_id:scope.organizationId,client_id:scope.clientId,vacancy_id:vacancyId,
    vacancy_version:1,authorized_by:actor,authorized_at:'2026-01-01T00:00:00Z',revoked_at:null};
  const now=Date.parse('2026-11-03T00:00:00Z');
  assert.equal(hasPublicationAuthorization(scope,vacancy,approval,now),true);
  for(const a of [null,{...approval,revoked_at:'2026-02-01T00:00:00Z'},
    {...approval,client_id:id(8)},{...approval,vacancy_version:2},{...approval,authorized_at:'2099-01-01T00:00:00Z'}])
    assert.equal(hasPublicationAuthorization(scope,vacancy,a,now),false);
});
