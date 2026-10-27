import test from 'node:test';
import assert from 'node:assert/strict';
import {auditScenarioForPublication} from '../lib/detroid/scenario-publication-audit.ts';

const sample = () => ({
  id: 'editor-case', version: 1, start: 'start', initial: {risk: 0}, nodes: [
    {id:'start',title:'Start',choices:[
      {id:'short',label:' Short   route ',next:'review',delta:{},later:[{at:'investigate',delta:{risk:2}}]},
      {id:'long',label:'Long route',next:'investigate',delta:{},later:[{at:'extra',delta:{risk:2}}]},
      {id:'safe',label:'short route',next:'review',delta:{},later:[{at:'review',delta:{risk:2}}]},
    ]},
    {id:'investigate',title:'Investigate',choices:[
      {id:'direct',label:'Direct',next:'review',delta:{}},
      {id:'detour',label:'Detour',next:'extra',delta:{}},
    ]},
    {id:'extra',title:'Extra',choices:[{id:'continue',label:'Continue',next:'review',delta:{}}]},
    {id:'review',title:'Review',choices:[{id:'close',label:'Close',next:'end',delta:{}}]},
    {id:'end',title:'End',terminal:true,choices:[]},
  ],
});

test('detects impossible deferred effects, conditional effects, and duplicate choice labels', () => {
  const report = auditScenarioForPublication(sample());
  assert.equal(report.hasBlockingIssues, true);
  assert.deepEqual(report.stats, {nodes:5,choices:7,terminalNodes:1,shortestRouteDecisions:2,longestRouteDecisions:4,completedRoutes:4,routesCappedAt:1_000_000});
  assert.deepEqual(report.findings, [
    {code:'CONDITIONAL_DELAYED_EFFECT',severity:'warning',node:'start',choice:'long',target:'extra'},
    {code:'DUPLICATE_CHOICE_LABEL',severity:'warning',node:'start',choice:'safe',otherChoice:'short'},
    {code:'DEAD_DELAYED_EFFECT',severity:'blocker',node:'start',choice:'short',target:'investigate'},
  ]);
});

test('a route with guaranteed deferred effects is eligible for an editorial review, not auto publication', () => {
  const scenario=sample();
  const choices=scenario.nodes[0].choices;
  choices[0].later[0].at='review';
  choices[1].later[0].at='review';
  choices[2].label='Distinct';
  const result=auditScenarioForPublication(scenario);
  assert.equal(result.hasBlockingIssues,false);
  assert.deepEqual(result.findings,[]);
  assert.equal(Object.hasOwn(result,'published'),false);
  assert.equal(Object.hasOwn(result,'approved'),false);
});

test('route counting is capped and never enumerates an exponential number of paths', () => {
  const n=21;
  const nodes=[];
  for(let i=0;i<n;i++) nodes.push({id:'stage'+i,title:'Stage',choices:[
    {id:'a',label:'A',next:'stage'+(i+1),delta:{}},
    {id:'b',label:'B',next:'stage'+(i+1),delta:{}},
  ]});
  nodes.push({id:'stage'+n,title:'Finished',terminal:true,choices:[]});
  const report=auditScenarioForPublication({id:'large',version:1,start:'stage0',initial:{},nodes});
  assert.equal(report.stats.completedRoutes,null);
  assert.equal(report.stats.shortestRouteDecisions,n);
  assert.equal(report.stats.longestRouteDecisions,n);
  assert.equal(report.hasBlockingIssues,false);
});

test('invalid scenario structure is rejected by the existing engine validator', () => {
  const scenario=sample();
  scenario.nodes[3].choices[0].next='start';
  assert.throws(()=>auditScenarioForPublication(scenario),/SCENARIO_CYCLE/);
});

test('audit neither mutates draft nor exposes labels, metrics, private decisions or scores', () => {
  const scenario=sample();
  const before=JSON.stringify(scenario);
  const result=auditScenarioForPublication(scenario);
  assert.equal(JSON.stringify(scenario),before);
  for(const forbidden of ['Short route','Investigate','risk','competency','score','employee']){
    assert.equal(JSON.stringify(result).includes(forbidden),false);
  }
  assert.deepEqual(auditScenarioForPublication(scenario),result);
});

test('the currently playable first chapter retains all 24 paths and valid deferred effects', async () => {
  const {FIRST_CHAPTER} = await import('../lib/detroid/campaign.ts');
  const report=auditScenarioForPublication(FIRST_CHAPTER);
  assert.equal(report.hasBlockingIssues,false);
  assert.deepEqual(report.findings,[]);
  assert.equal(report.stats.completedRoutes,24);
  assert.equal(report.stats.shortestRouteDecisions,3);
  assert.equal(report.stats.longestRouteDecisions,5);
});
