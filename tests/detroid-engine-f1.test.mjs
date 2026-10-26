import test from 'node:test';
import assert from 'node:assert/strict';
import {referenceCase,f1CampaignInventory,referenceEvidenceMapping} from '../lib/detroid/f1-reference-case.ts';
import {validateF1Case,replayF1,viewF1,debriefF1,compareF1,reviewF1} from '../lib/detroid/f1-professional-simulation.ts';
import {replay} from '../lib/detroid/engine.ts';
import {FIRST_CHAPTER} from '../lib/detroid/campaign.ts';
import {validateEvidenceMapping} from '../lib/detroid/evidence-candidates.ts';

const envelope=(c,actions=[])=>({scenarioId:c.scenario.id,scenarioVersion:c.scenario.version,rubricVersion:c.rubricVersion,difficulty:c.difficulty,company:' Compañía Álamo ',actions});
const consult=(node,information)=>({kind:'consult',requestId:'consult-'+information,node,information});
function decision(c,node,choice,used=[]){
 return {kind:'decide',command:{requestId:'decision-'+node,node,choice,reason:'Contrasto los hechos, la incertidumbre y el coste de oportunidad.',confidence:80,assistance:'independent'},reasoning:{usedInformation:used,assumptions:'El dato de uso puede no representar valor económico.',rejectedAlternative:c.scenario.nodes.find(n=>n.id===node).choices.find(o=>o.id!==choice).id,opportunityCost:'Dedicar capacidad ahora retrasa otras cuentas.',expectedOutcome:'Acordar un compromiso verificable con el cliente.',verification:'Confirmar el resultado con responsable y fecha.'}};
}
function finish(c,select=()=>0,research=true){
 const input=envelope(c);
 while(!replayF1(c,input).state.finished){
  const state=replayF1(c,input);
  if(research)for(const info of c.information.filter(i=>i.at.includes(state.state.node)&&!state.knownInformation.includes(i.id)))input.actions.push(consult(state.state.node,info.id));
  const v=viewF1(c,input),choice=v.choices[select(v)];
  input.actions.push(decision(c,v.node,choice.id,replayF1(c,input).knownInformation));
 }
 return input;
}

test('F1 preserves v1, uses real roles, inventories 24 chapters without publishing titles',()=>{
 const original=JSON.stringify(FIRST_CHAPTER),c=referenceCase();validateF1Case(c);
 assert.equal(c.scenario.version,2);assert.deepEqual(c.roles,['customer_success','account_manager']);
 assert.equal(referenceCase('constrained').scenario.version,3);assert.equal(JSON.stringify(FIRST_CHAPTER),original);
 for(const difficulty of ['standard','constrained']){
  const mapping=referenceEvidenceMapping(difficulty);validateEvidenceMapping(referenceCase(difficulty).scenario,mapping);
  assert.equal(mapping.caseFamilyKey,'cs-am-renewal-adoption');assert.equal(mapping.links.length,8);
 }
 const inventory=f1CampaignInventory().flatMap(s=>s.chapters);
 assert.equal(inventory.length,24);assert.equal(inventory.filter(c=>c.status==='editorial_only').length,23);
 assert.ok(inventory.every(c=>!c.availableInProduct));
 assert.throws(()=>referenceCase('invented'),/INVALID_F1_DIFFICULTY/);
});
test('active discovery reveals only consulted facts, spends the actor resource and enables a conditional option',()=>{
 const c=referenceCase(),input=finish(c,()=>0,false);
 const end=input.actions.findIndex(a=>a.kind==='decide'&&a.command.node==='economics');input.actions=input.actions.slice(0,end);
 assert.ok(!viewF1(c,input).choices.some(o=>o.id==='concession'));
 assert.throws(()=>replayF1(c,{...input,actions:[...input.actions,decision(c,'economics','concession')]}),/F1_INFORMATION_REQUIRED/);
 const before=replayF1(c,input).resources;
 input.actions.push(consult('economics','terms'),consult('economics','authority'));
 const v=viewF1(c,input);assert.ok(v.choices.some(o=>o.id==='concession'));
 assert.equal(v.resources.finance_time,before.finance_time-1);assert.equal(v.information.length,2);
 const raw=JSON.stringify(v);for(const hidden of ['criteria','later','pending','metricBounds','verification','pilot'])assert.ok(!raw.includes('"'+hidden+'"'));
 assert.throws(()=>replayF1(c,{...input,actions:[...input.actions,consult('economics','pilot')]}),/F1_INFORMATION_UNAVAILABLE/);
});
test('consultation and decision retries are semantic and cannot change the original reasoning',()=>{
 const c=referenceCase(),query=consult('request','usage'),d=decision(c,'request','investigate',['usage']);
 const input=envelope(c,[query,d]);
 assert.deepEqual(replayF1(c,envelope(c,[query,structuredClone(query),d,structuredClone(d)])),replayF1(c,input));
 const changed=structuredClone(d);changed.reasoning.verification='Ahora propongo otra comprobación.';
 assert.throws(()=>replayF1(c,envelope(c,[query,d,changed])),/IDEMPOTENCY_CONFLICT/);
 assert.throws(()=>replayF1(c,envelope(c,[query,{...query,requestId:'again'}])),/F1_INFORMATION_ALREADY_KNOWN/);
});
test('research and decisions reject unavailable, unconsulted and invalid alternative evidence',()=>{
 const c=referenceCase(),d=decision(c,'request','investigate',['usage']);
 assert.throws(()=>replayF1(c,envelope(c,[d])),/F1_UNCONSULTED_INFORMATION/);
 d.reasoning.usedInformation=[];d.reasoning.rejectedAlternative='investigate';
 assert.throws(()=>replayF1(c,envelope(c,[d])),/F1_INVALID_ALTERNATIVE/);
 assert.throws(()=>replayF1(c,envelope(c,[consult('forecast','pipeline')])),/STALE_DECISION/);
 assert.throws(()=>replayF1(c,envelope(c,[{...d,reasoning:null}])),/INVALID_F1_ACTION/);
});
test('F1 resources, metric boundaries and action count are enforced without accepting derived client values',()=>{
 const c=referenceCase();c.resources.support_time=0;
 assert.throws(()=>replayF1(c,envelope(c,[consult('request','usage')])),/F1_RESOURCE_EXHAUSTED/);
 const bounded=referenceCase();bounded.metricBounds.capacity.min=60;
 assert.throws(()=>replayF1(bounded,envelope(bounded,[decision(bounded,'request','investigate')])),/F1_METRIC_BOUND/);
 assert.throws(()=>replayF1(c,envelope(c,Array(257).fill(consult('request','usage')))),/F1_ACTION_LIMIT/);
 const input=envelope(c);input.metrics={trust:999};input.resources={support_time:999};
 assert.equal(replayF1(c,input).state.metrics.trust,50);assert.equal(replayF1(c,input).resources.support_time,0);
});
test('version, rubric and difficulty mismatches cannot silently reinterpret an attempt',()=>{
 const c=referenceCase();
 for(const patch of [{scenarioVersion:1},{scenarioId:'other'},{rubricVersion:'new'},{difficulty:'constrained'}])assert.throws(()=>replayF1(c,{...envelope(c),...patch}),/F1_VERSION_MISMATCH/);
 assert.throws(()=>replayF1(c,{...envelope(c),company:'<script>'}),/INVALID_COMPANY_NAME/);
});
test('all reference decision routes finish with and without research under both difficulties, with deterministic replay and complete rubric coverage',()=>{
 let routes=0;
 for(const difficulty of ['standard','constrained'])for(const research of [true,false]){
  const c=referenceCase(difficulty);
  function walk(input){
   let state=replayF1(c,input);
   if(state.state.finished){
    routes++;assert.deepEqual(replayF1(c,structuredClone(input)),state);
    const packet=debriefF1(c,input);assert.equal(packet.decisions.length,state.state.events.length);
    assert.ok(packet.decisions.every(d=>d.criteria.criteria.length&&d.reviewState==='pending_human_review'));
    return;
   }
   const actions=[...input.actions];
   if(research)for(const i of c.information.filter(i=>i.at.includes(state.state.node)&&!state.knownInformation.includes(i.id)))actions.push(consult(state.state.node,i.id));
   const researched={...input,actions},view=viewF1(c,researched);assert.ok(view.choices.length);
   for(const option of view.choices)walk({...researched,actions:[...actions,decision(c,view.node,option.id,replayF1(c,researched).knownInformation)]});
  }
  walk(envelope(c));
 }
 assert.equal(routes,960);
});
test('delayed effects retain causal sequence; recovery remains a separate decision and never erases the promise',()=>{
 const c=referenceCase(),input=finish(c,v=>v.node==='request'?1:0,false),state=replayF1(c,input),packet=debriefF1(c,input);
 const effect=packet.observedEffects.find(e=>e.causeSequence===1);
 assert.deepEqual(effect.delta,{capacity:-25,risk:20,trust:-15});
 assert.equal(state.state.events[0].choice,'promise');assert.equal(state.state.events[2].choice,'recover');
 assert.deepEqual(replay(c.scenario,state.state.events).metrics,state.state.metrics);
 assert.throws(()=>debriefF1(c,envelope(c)),/ATTEMPT_NOT_FINISHED/);
});
test('post-attempt comparison separates research, order, reasoning, confidence and help without a winner',()=>{
 const c=referenceCase(),a=finish(c,()=>0,true),b=finish(c,()=>0,false);
 const result=compareF1(c,{id:'a',revision:1,attempt:a},{id:'b',revision:0,attempt:b});
 assert.ok(result.research.left.length>result.research.right.length);assert.ok(result.metrics.every(m=>m.difference===0));
 assert.equal(result.grantsIndependentEvidence,false);assert.equal(result.rubricVersion,c.rubricVersion);
 for(const key of ['winner','competencyLevel','score'])assert.ok(!Object.hasOwn(result,key));
 const incompatible={...b,difficulty:'constrained'};
 assert.throws(()=>compareF1(c,{id:'a',revision:1,attempt:a},{id:'b',revision:1,attempt:incompatible}),/F1_VERSION_MISMATCH/);
 assert.throws(()=>compareF1(c,{id:'a',revision:1,attempt:a},{id:'b',revision:1,attempt:envelope(c)}),/ATTEMPT_NOT_FINISHED/);
});
test('editorial validation rejects missing coverage, invented competencies, roles, resources and unsafe keys',()=>{
 const mutations=[c=>c.rubric.pop(),c=>c.rubric[0].criteria[0].competencies=['invented'],c=>c.roles=['invented'],c=>c.rules.pop(),c=>c.rules[0].requires=['missing'],c=>c.resources.support_time=-1,c=>c.information[0].at=['close'],c=>c.actors[0].resource='missing',c=>c.metricBounds.unknown={min:0,max:1},c=>c.resources=JSON.parse('{"__proto__":1}')];
 for(const mutate of mutations){const c=referenceCase();mutate(c);assert.throws(()=>validateF1Case(c),/INVALID_F1_/);}
});
test('human reviews are criterion-specific, append-only and idempotent; corrections preserve the earlier judgment',()=>{
 const c=referenceCase(),input=finish(c),first={requestId:'review-1',decisionSequence:1,criterion:'scope',outcome:'needs_revision',comment:'Explicar por qué la evidencia cambia el compromiso.',supersedes:null};
 const correction={...first,requestId:'review-2',outcome:'supported',comment:'La aclaración identifica responsable y comprobación.',supersedes:'review-1'};
 const result=reviewF1(c,input,[first,first,correction]);
 assert.equal(result.history.length,2);assert.equal(result.criteria[0].review.outcome,'supported');assert.equal(result.grantsValidatedCompetency,false);
 assert.throws(()=>reviewF1(c,input,[first,{...correction,supersedes:null}]),/F1_REVIEW_CONFLICT/);
 assert.throws(()=>reviewF1(c,input,[{...first,criterion:'invented'}]),/F1_REVIEW_SOURCE_MISMATCH/);
 assert.throws(()=>reviewF1(c,input,[first,{...first,comment:'Otro juicio con la misma clave.'}]),/IDEMPOTENCY_CONFLICT/);
});
test('outputs and mutable candidate copies cannot rewrite input history, rubric or replay state',()=>{
 const c=referenceCase(),input=finish(c),before=JSON.stringify({c,input});
 const result=debriefF1(c,input);result.decisions[0].criteria.criteria[0].instruction='mutated';result.decisions[0].reasoning.usedInformation.push('fake');
 assert.equal(JSON.stringify({c,input}),before);
 const other=referenceCase();other.scenario.initial.capacity=0;assert.equal(referenceCase().scenario.initial.capacity,60);
});
