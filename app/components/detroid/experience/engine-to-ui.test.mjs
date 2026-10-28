import test from 'node:test';
import assert from 'node:assert/strict';
import {replay} from '../../../../lib/detroid/engine.ts';
import {journey} from '../../../../lib/detroid/retrospective.ts';
import {publicExperienceView} from './public-experience.ts';

/** Real deterministic engine and journey projection; fixtures contain
 * no real users or companies and never contact Supabase or the API. */
const scenario=()=>({
 id:'fixture_scenario',version:1,start:'discovery',initial:{trust:40,value:10},
 nodes:[
  {id:'discovery',title:'Diagnóstico',choices:[
   {id:'research',label:'Verificar datos',next:'execution',delta:{trust:2},
    later:[{at:'execution',delta:{trust:1}},{at:'review',delta:{value:3}}]},
   {id:'rush',label:'Actuar sin verificar',next:'execution',delta:{trust:-2}},
  ]},
  {id:'execution',title:'Ejecución',choices:[
   {id:'act',label:'Actuar de forma responsable',next:'review',delta:{trust:2},
    later:[{at:'review',delta:{value:1}}]},
  ]},
  {id:'review',title:'Revisión',choices:[
   {id:'complete',label:'Completar revisión',next:'done',delta:{value:1}},
  ]},
  {id:'done',title:'Cierre',terminal:true,choices:[]},
 ],
});
const command=(requestId,node,choice)=>({
 requestId,node,choice,reason:'Decisión analizada con información suficiente',
 confidence:75,assistance:'independent',
});
const commands=()=>[
 command('request_a','discovery','research'),
 command('request_b','execution','act'),
 command('request_c','review','complete'),
];
function projected(decisions){
 const path=journey(scenario(),decisions);
 const result=publicExperienceView({
  kind:'ready',
  journey:{...path,id:'attempt_1',revision:decisions.length,company:'Compañía simulada'},
 });
 assert.equal(result.kind,'ready','a real engine Journey should render');
 return result.journey;
}

test('engine initial state renders a one-node active journey without options leaking hidden nodes',()=>{
 const current=projected([]);
 assert.deepEqual(current.nodes.map(n=>n.id),['discovery']);
 assert.equal(current.edges.length,0);
 assert.equal(current.choices.length,2);
 assert.equal(current.finished,false);
 assert.ok(!JSON.stringify(current).includes('done'));
});
test('engine first decision retains observed effects caused by that same decision',()=>{
 const current=projected(commands().slice(0,1));
 assert.deepEqual(current.nodes.map(n=>n.id),['discovery','execution']);
 const effect=current.nodes[0].decision.effects;
 assert.equal(effect.length,1);
 assert.deepEqual(effect[0],{key:'1-0',causeSequence:1,observedSequence:1,delta:{trust:1}});
 assert.equal(current.edges[0].sequence,1);
});
test('engine second decision retains both delayed and same-event observed effects',()=>{
 const current=projected(commands().slice(0,2));
 assert.deepEqual(current.nodes.map(n=>n.id),['discovery','execution','review']);
 const effects=current.nodes[1].decision.effects;
 assert.equal(effects.length,2);
 assert.deepEqual(effects.map(e=>[e.causeSequence,e.observedSequence]),[[1,2],[2,2]]);
 assert.equal(current.choices.length,1);
});
test('completed engine attempt renders only the visited path with no open choices',()=>{
 const current=projected(commands());
 assert.equal(current.finished,true);
 assert.equal(current.current,'done');
 assert.equal(current.nodes.at(-1).status,'completed');
 assert.equal(current.choices.length,0);
 assert.deepEqual(current.edges.map(e=>e.sequence),[1,2,3]);
});
test('all projected event decisions are numbered consecutively without local scoring',()=>{
 const current=projected(commands());
 assert.deepEqual(current.nodes.filter(n=>n.decision).map(n=>n.decision.sequence),[1,2,3]);
 assert.equal(current.nodes.length,current.edges.length+1);
 assert.equal(current.nodes.some(n=>Object.hasOwn(n,'newScore')),false);
});
test('engine output plus arbitrary private metadata never passes private fields to UI',()=>{
 const path=journey(scenario(),commands());
 path.privateMemberIds=['SECRET_MEMBER'];
 path.nodes[0].decision.requestId='SECRET_REQUEST';
 path.nodes[1].ownerEmail='SECRET_EMAIL';
 const safe=publicExperienceView({kind:'ready',journey:{
  ...path,id:'attempt_1',revision:3,company:'Compañía simulada',
 }});
 assert.equal(safe.kind,'ready');
 for(const secret of ['SECRET_MEMBER','SECRET_REQUEST','SECRET_EMAIL'])
  assert.ok(!JSON.stringify(safe).includes(secret),secret);
});
test('tampering with the engine-generated causal source yields a denied view',()=>{
 const path=journey(scenario(),commands().slice(0,2));
 path.nodes[1].decision.effects[0].causeSequence=99;
 const safe=publicExperienceView({kind:'ready',journey:{
  ...path,id:'attempt_1',revision:2,company:'Compañía simulada',
 }});
 assert.deepEqual(safe,{kind:'denied'});
});
test('tampering with an actual engine-generated edge yields a denied view',()=>{
 const path=journey(scenario(),commands().slice(0,2));
 path.edges[0].to='review';
 const safe=publicExperienceView({kind:'ready',journey:{
  ...path,id:'attempt_1',revision:2,company:'Compañía simulada',
 }});
 assert.deepEqual(safe,{kind:'denied'});
});
test('engine alternative that was not chosen never reaches the authorized UI projection',()=>{
 const current=projected(commands().slice(0,1));
 assert.ok(!JSON.stringify(current).includes('Actuar sin verificar'));
 assert.ok(!JSON.stringify(current).includes('rush'));
});
test('real engine replay and redacted public journey do not mutate commands or scenario',()=>{
 const s=scenario(),inputs=commands();
 const before=JSON.stringify([s,inputs]);
 const path=journey(s,inputs);
 assert.equal(replay(s,inputs).events.length,3);
 const safe=publicExperienceView({kind:'ready',journey:{...path,id:'attempt_1',
   revision:3,company:'Compañía simulada'}});
 assert.equal(safe.kind,'ready');
 assert.equal(JSON.stringify([s,inputs]),before);
});

test('pending effects whose trigger never occurs do not enter the public journey',()=>{
 const s=scenario();s.nodes[0].choices[0].later.push({at:'discovery',delta:{trust:900}});
 const input=commands(),state=replay(s,input);
 assert.equal(state.pending.length,1);
 const publicView=publicExperienceView({kind:'ready',journey:{...journey(s,input),
   id:'attempt_2',revision:3,company:'Empresa simulada'}});
 assert.equal(publicView.kind,'ready');
 assert.equal(JSON.stringify(publicView).includes('900'),false);
 assert.equal(JSON.stringify(publicView).includes('pending'),false);
});
test('a legitimate terminal-start scenario renders a completed single-node journey',()=>{
 const s={id:'terminal_start',version:1,start:'done',initial:{trust:1},
  nodes:[{id:'done',title:'Terminado',terminal:true,choices:[]}]};
 const publicView=publicExperienceView({kind:'ready',journey:{...journey(s,[]),
   id:'attempt_3',revision:0,company:'Empresa simulada'}});
 assert.equal(publicView.kind,'ready');
 assert.equal(publicView.journey.finished,true);
 assert.equal(publicView.journey.nodes.length,1);
 assert.equal(publicView.journey.nodes[0].status,'completed');
 assert.deepEqual(publicView.journey.choices,[]);
});
test('retrying the identical request does not create a second recorded decision',()=>{
 const first=commands()[0],inputs=[first,{...first}];
 const recorded=replay(scenario(),inputs);
 assert.equal(recorded.events.length,1);
 const publicView=publicExperienceView({kind:'ready',journey:{...journey(scenario(),inputs),
   id:'attempt_4',revision:1,company:'Empresa simulada'}});
 assert.equal(publicView.kind,'ready');
 assert.equal(publicView.journey.edges.length,1);
 assert.equal(publicView.journey.nodes[0].decision.sequence,1);
});
test('the public journey preserves finite observed metrics without recalculating a score',()=>{
 const s=scenario(),inputs=commands().slice(0,2),state=replay(s,inputs);
 const publicView=publicExperienceView({kind:'ready',journey:{...journey(s,inputs),
  id:'attempt_5',revision:2,company:'Empresa simulada'}});
 assert.equal(publicView.kind,'ready');
 assert.deepEqual(publicView.journey.nodes[1].decision.after,state.events[1].after);
 assert.equal(publicView.journey.nodes[1].decision.after.trust,45);
 assert.equal(publicView.journey.nodes[1].decision.after.value,14);
});
test('simulated Unicode company name remains canonical across the engine and UI',()=>{
 const s=scenario(),path=journey(s,commands().slice(0,1));
 const publicView=publicExperienceView({kind:'ready',journey:{...path,
   id:'attempt_6',revision:1,company:'Café de formación'}});
 assert.equal(publicView.kind,'ready');
 assert.equal(publicView.journey.company,'Café de formación');
});
test('untrusted control characters in a company label are not sent to React',()=>{
 const path=journey(scenario(),[]);
 const publicView=publicExperienceView({kind:'ready',journey:{...path,
   id:'attempt_7',revision:0,company:'Simulada\u202eInvierte'}});
 assert.deepEqual(publicView,{kind:'denied'});
});
