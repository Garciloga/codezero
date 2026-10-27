import test from 'node:test';
import assert from 'node:assert/strict';
import {FIRST_CHAPTER} from '../lib/detroid/campaign.ts';
import {replay} from '../lib/detroid/engine.ts';
import {prepareCorporateScenarioDraft,validateEditorContent} from '../lib/detroid/enterprise/editor.ts';

function fixture(){
 const tenant='org-a',actorId='owner-a',base=structuredClone(FIRST_CHAPTER);
 let accessCalls=0,templateCalls=0,active=true,role='owner';
 const source={async loadAccessSnapshot(userId,organizationId){accessCalls++;return {
  profile:{id:userId,status:active?'active':'suspended'},organization:{id:organizationId,active:true},
  membership:organizationId===tenant?{organizationId,userId,role,active}:null,laboratoryGrants:[],
 };}};
 const registered={id:'core-case',version:1,status:'approved',scope:{kind:'global'},scenario:structuredClone(base)};
 const templates={async getApprovedTemplate(id,version){templateCalls++;return id===registered.id&&version===registered.version?structuredClone(registered):null;}};
 const input={organizationId:tenant,teamId:null,id:'fictional_case',version:1,templateId:'core-case',templateVersion:1,
  sourceDeclaration:'synthetic',scenario:{...base,id:'fictional_case'},actors:[{id:'decision_lead',fictionalRole:'Coordinador ficticio',goal:'Resolver un compromiso'}],
  constraints:[{id:'capacity_limit',description:'Capacidad de equipo ficticia limitada'}],
  rubrics:[{id:'rationale',criterion:'Justifica las alternativas',evidenceToReview:'Revisar el razonamiento',requiresHumanReview:true}],
  bindings:{nodeActors:{request:['decision_lead']},choiceConstraints:{'request/promise':['capacity_limit']}},
 };
 const run=(custom=input,resource={organizationId:tenant,teamId:null})=>prepareCorporateScenarioDraft(actorId,resource,custom,{access:source,templates});
 return {tenant,actorId,input,base,registered,run,source,templates,setActive:x=>active=x,setRole:x=>role=x,calls:()=>({accessCalls,templateCalls})};
}
test('prepares a canonical draft using approved template, native engine and synthetic human-review attestation',async()=>{
 const f=fixture();const templateBefore=JSON.stringify(f.registered);
 f.input.scenario.nodes[0].score=9999; f.input.actors[0].autoCertification=true;const before=JSON.stringify(f.input);
 const result=await f.run();
 assert.equal(result.state,'draft');assert.deepEqual(result.template,{id:'core-case',version:1,approved:true});
 assert.deepEqual(result.syntheticAttestation,{claimedBy:'owner-a',verified:false,humanReviewRequired:true});
 assert.equal(result.scenario.nodes[0].score,undefined);assert.equal(result.actors[0].autoCertification,undefined);
 assert.equal(result.organizationId,'org-a');assert.equal(result.rubrics[0].requiresHumanReview,true);
 assert.equal(replay(result.scenario,[]).node,'request');
 assert.equal(JSON.stringify(f.input),before); // no mutations from preparation
 assert.equal(JSON.stringify(f.registered),templateBefore);
});
test(' rejects unauthorised tenant and team without reading the approved template',async()=>{
 const f=fixture();
 await assert.rejects(f.run(f.input,{organizationId:'org-b'}),/NOT_FOUND/);
 await assert.rejects(f.run(f.input,{organizationId:'org-a',teamId:'team-secret'}),/NOT_FOUND/);
 assert.equal(f.calls().templateCalls,0);
});
test('revocation and role changes remove edit even after prior successful use',async()=>{
 const f=fixture();await f.run();f.setRole('manager');
 await assert.rejects(f.run(),/NOT_FOUND/);
 f.setRole('owner');f.setActive(false);
 await assert.rejects(f.run(),/NOT_FOUND/);
 assert.equal(f.calls().templateCalls,1);
});
test('denies absent, unapproved, and cross-organization templates',async()=>{
 const f=fixture();
 await assert.rejects(f.run({...f.input,templateVersion:99}),/TEMPLATE_UNAVAILABLE/);
 f.registered.status='pending';await assert.rejects(f.run(),/TEMPLATE_UNAVAILABLE/);
 f.registered.status='approved';f.registered.scope={kind:'organization',organizationId:'org-b'};
 await assert.rejects(f.run(),/TEMPLATE_UNAVAILABLE/);
 f.registered.scope={kind:'organization',organizationId:'org-a'};assert.equal((await f.run()).state,'draft');
});
test('cannot invent metric dimensions or remove template anchor nodes',async()=>{
 const f=fixture();
 let changed=structuredClone(f.input);changed.scenario.initial.fake_skill=7;
 await assert.rejects(f.run(changed),/INVALID_EDITOR_INPUT/);
 changed=structuredClone(f.input);changed.scenario.nodes=changed.scenario.nodes.filter(n=>n.id!=='findings');
 await assert.rejects(f.run(changed),/INVALID_EDITOR_INPUT|INVALID_CHOICE/);
});
test('rejects impossible delayed consequences while accepting configured choices, events and constraints',async()=>{
 const f=fixture();let changed=structuredClone(f.input);
 changed.scenario.nodes.find(n=>n.id==='review').choices[0].later=[{at:'findings',delta:{trust:-2}}];
 await assert.rejects(f.run(changed),/INVALID_EDITOR_INPUT/);
 changed=structuredClone(f.input);changed.scenario.nodes.find(n=>n.id==='request').choices[0].later=[{at:'review',delta:{trust:-2}}];
 const result=await f.run(changed);assert.equal(result.scenario.nodes[0].choices[0].later[0].at,'review');
});
test('invalid actor, constraint, option references and missing start actor fail',async()=>{
 const f=fixture();const variants=[];let input;
 input=structuredClone(f.input);input.bindings.nodeActors.request=['unknown'];variants.push(input);
 input=structuredClone(f.input);input.bindings.choiceConstraints['request/promise']=['unlisted'];variants.push(input);
 input=structuredClone(f.input);input.bindings.choiceConstraints['invalid/choice']=['capacity_limit'];variants.push(input);
 input=structuredClone(f.input);input.bindings.nodeActors={};variants.push(input);
 input=structuredClone(f.input);input.rubrics[0].requiresHumanReview=false;variants.push(input);
 input=structuredClone(f.input);input.actors.push({...input.actors[0]});variants.push(input);
 for(const bad of variants)await assert.rejects(f.run(bad),/INVALID_EDITOR_INPUT/);
});
test('PII, markup, control characters and invalid declarations cannot enter editorial text',async()=>{
 const f=fixture();const variants=[];let input;
 input=structuredClone(f.input);input.scenario.nodes[0].title='contacto: example@real.mx';variants.push(input);
 input=structuredClone(f.input);input.actors[0].goal='Entra en https://internal.test/docs';variants.push(input);
 input=structuredClone(f.input);input.constraints[0].description='<script>alert(1)</script>';variants.push(input);
 input=structuredClone(f.input);input.rubrics[0].criterion='Texto\u202eOculto';variants.push(input);
 input=structuredClone(f.input);input.sourceDeclaration='customer_data';variants.push(input);
 for(const bad of variants)await assert.rejects(f.run(bad),/INVALID_EDITOR_INPUT/);
});
test('retains approved native path only; rejects cycles, unknown choice destinations and wrong start',async()=>{
 const f=fixture();let input;
 input=structuredClone(f.input);input.scenario.start='review';await assert.rejects(f.run(input),/INVALID_EDITOR_INPUT/);
 input=structuredClone(f.input);input.scenario.nodes[0].choices[0].next='request';
 await assert.rejects(f.run(input),/SCENARIO_CYCLE/);
 input=structuredClone(f.input);input.scenario.nodes[0].choices[0].next='missing';
 await assert.rejects(f.run(input),/INVALID_CHOICE/);
});
test('pure validation cannot approve an untrusted registry snapshot or bypass editorial review',()=>{
 const f=fixture();
 const trusted=f.registered;
 assert.equal(validateEditorContent(f.input,trusted).rubrics[0].requiresHumanReview,true);
 assert.throws(()=>validateEditorContent({...f.input,rubrics:[]},trusted),/INVALID_EDITOR_INPUT/);
 assert.throws(()=>validateEditorContent(f.input,{...trusted,status:'pending'}),/TEMPLATE_UNAVAILABLE/);
});
test('allows an authorized manager to edit only with a dedicated scoped edit grant',async()=>{
 const f=fixture(); f.setRole('manager');
 let canEdit=true;
 const access={async loadAccessSnapshot(actorId,organizationId){return {
  profile:{id:actorId,status:'active'},organization:{id:organizationId,active:true},
  membership:{organizationId,userId:actorId,role:'manager',active:true},
  laboratoryGrants:canEdit?[{organizationId,userId:actorId,permission:'edit',teamId:'team-one',active:true}]:[],
 };}};
 const run=(resource,editorInput)=>prepareCorporateScenarioDraft(f.actorId,resource,editorInput,{access,templates:f.templates});
 const input={...f.input,teamId:'team-one'};
 const resource={organizationId:'org-a',teamId:'team-one'};
 assert.equal((await run(resource,input)).state,'draft');
 await assert.rejects(run({organizationId:'org-a',teamId:'team-two'},{...input,teamId:'team-two'}),/NOT_FOUND/);
 canEdit=false;
 await assert.rejects(run(resource,input),/NOT_FOUND/);
});
test('can extend approved paths with new nodes and transitions without changing Detroid replay',async()=>{
 const f=fixture();const extra=structuredClone(f.input);
 const request=extra.scenario.nodes.find(n=>n.id==='request');
 request.choices.find(c=>c.id==='investigate').next='new_consultation';
 extra.scenario.nodes.push({id:'new_consultation',title:'Una nueva consulta con un actor ficticio',choices:[
  {id:'proceed',label:'Prosigue tras consultar al equipo',next:'findings',delta:{capacity:-2},later:[{at:'review',delta:{risk:-3}}]}
 ]});
 extra.bindings.nodeActors.new_consultation=['decision_lead'];
 const result=await f.run(extra);
 assert.equal(result.scenario.nodes.length,7);
 const state=replay(result.scenario,[{requestId:'r01',node:'request',choice:'investigate',reason:'Se debe consultar el alcance primero.',confidence:72,assistance:'independent'}]);
 assert.equal(state.node,'new_consultation');
 assert.equal(f.input.scenario.nodes.length,6);
});
