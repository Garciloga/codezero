import test from 'node:test';
import assert from 'node:assert/strict';
import {replay,decide,validateScenario,learnerView,companyName} from '../lib/detroid/engine.ts';
import {FIRST_CHAPTER as scenario,DETROID_STAGES} from '../lib/detroid/campaign.ts';
const cmd=(node,choice,requestId=node)=>({node,choice,requestId,reason:'Revisé los hechos y las alternativas disponibles.',confidence:70,assistance:'independent'});
test('campaign has eight stages, 24 editorial chapters and a valid playable first chapter',()=>{
 assert.equal(DETROID_STAGES.length,8);assert.equal(DETROID_STAGES.flatMap(s=>s.chapters).length,24);validateScenario(scenario);
});
test('every reachable route terminates with reproducible metrics',()=>{
 let endings=0;
 function walk(commands){const state=replay(scenario,commands);if(state.finished){endings++;assert.deepEqual(replay(scenario,structuredClone(commands)),state);return;}
 for(const choice of scenario.nodes.find(n=>n.id===state.node).choices)walk([...commands,cmd(state.node,choice.id)]);}
 walk([]);assert.ok(endings>=10);
});
test('delayed consequence applies once, with causal key, and retry is idempotent',()=>{
 const history=[cmd('request','promise'),cmd('commitment','check')];const state=replay(scenario,history);
 assert.equal(state.metrics.capacity,30);assert.deepEqual(state.events[1].triggered,['1-0']);assert.equal(state.pending.length,0);
 assert.deepEqual(decide(scenario,history,history[1]),state);
 assert.equal(decide(scenario,history,cmd('review','recover')).metrics.capacity,25);
 assert.throws(()=>decide(scenario,history,{...history[1],reason:'Cambio el motivo del mismo request.'}),/IDEMPOTENCY_CONFLICT/);
});
test('rejects skipped nodes, unknown choices, invalid confidence and post-completion decisions',()=>{
 assert.throws(()=>decide(scenario,[],cmd('review','recover')),/STALE_DECISION/);
 assert.throws(()=>decide(scenario,[],cmd('request','fake')),/INVALID_TRANSITION/);
 assert.throws(()=>decide(scenario,[],{...cmd('request','promise'),confidence:101}),/INVALID_COMMAND/);
 const h=[cmd('request','promise'),cmd('commitment','check'),cmd('review','recover')];
 assert.throws(()=>decide(scenario,h,cmd('close','fake')),/STALE_DECISION/);
});
test('client projection reveals only current options and observed state',()=>{
 const view=learnerView(scenario,[cmd('request','promise')]);
 assert.equal(view.node,'commitment');assert.equal(view.metrics.capacity,60);
 for(const c of view.choices)assert.deepEqual(Object.keys(c).sort(),['id','label']);
 assert.ok(!JSON.stringify(view).includes('later'));assert.ok(!JSON.stringify(view).includes('triggered'));
});
test('scenario editor rejects cycles, unreachable nodes, unknown metrics and duplicate options',()=>{
 const mutate=fn=>{const s=structuredClone(scenario);fn(s);return s;};
 assert.throws(()=>validateScenario(mutate(s=>s.nodes[0].choices[0].next='request')),/SCENARIO_CYCLE/);
 assert.throws(()=>validateScenario(mutate(s=>s.nodes.push({id:'orphan',title:'x',terminal:true,choices:[]}))),/UNREACHABLE_NODE/);
 assert.throws(()=>validateScenario(mutate(s=>s.nodes[0].choices[0].delta={unknown:1})),/INVALID_METRICS/);
 assert.throws(()=>validateScenario(mutate(s=>s.nodes[0].choices.push(s.nodes[0].choices[0]))),/INVALID_NODE/);
});
test('company names support accents and reject controls, markup and invalid length',()=>{
 assert.equal(companyName('  Compañía Horizonte  '),'Compañía Horizonte');
 for(const value of ['',null,'x'.repeat(81),'<script>','Empresa\nOculta','Empresa\u202eOculta'])assert.throws(()=>companyName(value),/INVALID_COMPANY_NAME/);
});
test('replay never mutates scenario or input history',()=>{
 const before=JSON.stringify(scenario),commands=[cmd('request','promise')],saved=JSON.stringify(commands);
 const state=replay(scenario,commands);state.metrics.trust=-999;
 assert.equal(JSON.stringify(scenario),before);assert.equal(JSON.stringify(commands),saved);assert.equal(replay(scenario,commands).metrics.trust,60);
});

test('validator handles maximum legal graph depth without recursive stack overflow',()=>{
 const nodes=Array.from({length:5000},(_,i)=>({id:'n'+i,title:'Paso '+i,terminal:i===4999,choices:i===4999?[]:[{id:'next',label:'Continuar',next:'n'+(i+1),delta:{}}]}));
 validateScenario({id:'deep',version:1,start:'n0',initial:{},nodes});
 nodes[4998].choices[0].next='n0';assert.throws(()=>validateScenario({id:'deep',version:1,start:'n0',initial:{},nodes}),/SCENARIO_CYCLE/);
});
test('malformed replay inputs and over-complex editorial data fail with bounded domain errors',()=>{
 for(const value of [null,{},'commands'])assert.throws(()=>replay(scenario,value),/INVALID_COMMANDS/);
 assert.throws(()=>replay(scenario,[null]),/INVALID_COMMAND/);
 const copy=structuredClone(scenario);copy.nodes[0].choices[0].later=Array(33).fill({at:'close',delta:{}});
 assert.throws(()=>validateScenario(copy),/INVALID_EFFECT/);
 copy.nodes[0].choices[0].later=[];copy.nodes[0].choices=Array.from({length:33},(_,i)=>({...copy.nodes[0].choices[0],id:'c'+i}));
 assert.throws(()=>validateScenario(copy),/INVALID_NODE/);
});
