import test from 'node:test';
import assert from 'node:assert/strict';
import {publicExperienceView} from './public-experience.ts';

const make=()=>({kind:'ready',journey:{id:'attempt_one',revision:2,company:'Compañía simulada',
 scenario:'scenario_one',version:1,finished:false,current:'step_next',
 nodes:[{id:'step_first',title:'Observado',status:'visited',
  decision:{sequence:1,choice:'go',label:'Avanzar',reason:'Motivo personal que decidí escribir',
   confidence:75,assistance:'independent',before:{trust:1},after:{trust:2},effects:[]}},
  {id:'step_next',title:'Siguiente',status:'current',decision:null}],
 edges:[{from:'step_first',to:'step_next',sequence:1}],choices:[{id:'choice_a',label:'Opción visible'}]},
 stage:{source:'authorized_campaign',title:'Etapa',completedSteps:1,totalSteps:3},
 delivery:{kind:'unknown'},goals:[{id:'goal_one',title:'Practicar',status:'pending',source:'authorized_plan'}],
 nextPractice:{source:'authorized_debrief',title:'Lectura',objective:'Aprender',criterion:'Revisión'}});
test('sanitizes private metadata from every nested component before client props',()=>{
 const v=make();v.journey.ownerId='SECRET_OWNER';v.journey.nodes[0].decision.requestId='SECRET_REQUEST';
 v.journey.edges[0].memberId='SECRET_MEMBER';v.journey.choices[0].futureBranch='SECRET_HIDDEN';
 v.goals[0].email='SECRET_EMAIL';v.stage.memberId='SECRET_STAGE';v.nextPractice.actor='SECRET_ACTOR';
 const json=JSON.stringify(publicExperienceView(v));
 for(const key of ['SECRET_OWNER','SECRET_REQUEST','SECRET_MEMBER','SECRET_HIDDEN','SECRET_EMAIL','SECRET_STAGE','SECRET_ACTOR'])
  assert.equal(json.includes(key),false,key);
});
test('preserves only visited journey, current choices and authorized personal justification',()=>{
 const x=publicExperienceView(make());assert.equal(x.kind,'ready');assert.equal(x.journey.nodes.length,2);
 assert.equal(x.journey.choices.length,1);assert.equal(x.journey.edges.length,1);
 assert.equal(x.journey.nodes[0].decision.reason,'Motivo personal que decidí escribir');
});
test('does not mutate input snapshots',()=>{
 const v=make(),before=JSON.stringify(v);publicExperienceView(v);assert.equal(JSON.stringify(v),before);
});
test('denied and pending views cannot leak stale journey props',()=>{
 for(const kind of ['denied','error','empty','loading'])
  assert.deepEqual(publicExperienceView({kind,journey:make().journey}),{kind});
});
test('wrong attempt IDs and empty histories are denied without rendering',()=>{
 for(const x of ['../leak','__proto__','']){const v=make();v.journey.id=x;assert.equal(publicExperienceView(v).kind,'denied');}
 const empty=make();empty.journey.nodes=[];assert.equal(publicExperienceView(empty).kind,'denied');
});
test('unvisited or incorrect edges never survive serialization',()=>{
 const a=make();a.journey.edges[0].to='unvisited';assert.equal(publicExperienceView(a).kind,'denied');
 const b=make();b.journey.edges[0].sequence=999;assert.equal(publicExperienceView(b).kind,'denied');
});
test('duplicate nodes or incorrect current step fail closed',()=>{
 const a=make();a.journey.nodes[1].id='step_first';assert.equal(publicExperienceView(a).kind,'denied');
 const b=make();b.journey.current='not_seen';assert.equal(publicExperienceView(b).kind,'denied');
});
test('only observed and past causal effects can cross the boundary',()=>{
 const v=make();v.journey.nodes[0].decision.effects=[{key:'rule',causeSequence:2,observedSequence:1,delta:{trust:1}}];
 assert.equal(publicExperienceView(v).kind,'denied');
});
test('invalid metrics and overlong content fail closed',()=>{
 const a=make();a.journey.nodes[0].decision.after.trust=Infinity;assert.equal(publicExperienceView(a).kind,'denied');
 const b=make();b.journey.company='X'.repeat(161);assert.equal(publicExperienceView(b).kind,'denied');
});
test('completed attempts never expose pending choices',()=>{
 const v=make();v.journey.finished=true;assert.equal(publicExperienceView(v).kind,'denied');
});
test('bad supplemental sources cannot be represented as verified',()=>{
 const a=make();a.stage.source='browser';assert.equal(publicExperienceView(a).kind,'denied');
 const b=make();b.nextPractice.source='browser';assert.equal(publicExperienceView(b).kind,'denied');
});
test('the projected view contains no prototype or additional fields',()=>{
 const v=make();v.journey.repository={secrets:true};v.journey.nodes[0].metricsInternal={private:true};
 const x=publicExperienceView(v);assert.equal(x.kind,'ready');assert.equal(JSON.stringify(x).includes('secrets'),false);
});

test('retains an effect caused and observed in the same valid decision',()=>{
 const v=make();
 v.journey.nodes[0].decision.effects=[{key:'1-0',causeSequence:1,observedSequence:1,delta:{trust:2}}];
 const publicView=publicExperienceView(v);
 assert.equal(publicView.kind,'ready');
 assert.deepEqual(publicView.journey.nodes[0].decision.effects,[
  {key:'1-0',causeSequence:1,observedSequence:1,delta:{trust:2}}
 ]);
});
test('denies observed effects whose earlier cause sequence is missing',()=>{
 const v=make();
 v.journey.nodes[0].decision.sequence=2;
 v.journey.edges[0].sequence=2;
 v.journey.nodes[0].decision.effects=[{key:'1-0',causeSequence:1,observedSequence:2,delta:{trust:2}}];
 assert.equal(publicExperienceView(v).kind,'denied');
});
test('denies effects falsely attributed to a future decision',()=>{
 const v=make();
 v.journey.nodes[0].decision.effects=[{key:'2-0',causeSequence:2,observedSequence:1,delta:{trust:2}}];
 assert.equal(publicExperienceView(v).kind,'denied');
});


test('rejects inherited or prototype-reserved metric names from authorized-looking journey',()=>{
 for(const name of ['__proto__','constructor','prototype']){
  const v=make();
  v.journey.nodes[0].decision.before=Object.fromEntries([[name,1]]);
  assert.deepEqual(publicExperienceView(v),{kind:'denied'},name);
 }
});
test('rejects a company display string with hidden directionality or unsafe markup',()=>{
 for(const company of ['Empresa\u202eInversa','<Empresa>','X'.repeat(81)]){
  const v=make();v.journey.company=company;
  assert.deepEqual(publicExperienceView(v),{kind:'denied'});
 }
});
test('rejects impossible campaign stage totals before client serialization',()=>{
 for(const [completed,total] of [[5,4],[0,0],[NaN,5],[1,-1]]){
  const v=make();v.stage.completedSteps=completed;v.stage.totalSteps=total;
  assert.deepEqual(publicExperienceView(v),{kind:'denied'});
 }
});
test('retains a verified bounded stage when engine data is coherent',()=>{
 const v=make();v.stage.completedSteps=2;v.stage.totalSteps=5;
 const output=publicExperienceView(v);
 assert.equal(output.kind,'ready');
 assert.equal(output.stage.completedSteps,2);
 assert.equal(output.stage.totalSteps,5);
});
