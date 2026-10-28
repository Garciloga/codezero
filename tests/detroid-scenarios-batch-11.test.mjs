import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {
  DETROID_NARRATIVE_METRICS,DETROID_NARRATIVE_METRIC_POLICY,isDetroidNarrativeMetricKey
} from '../lib/detroid/scenarios/metric-semantics.ts';
import {DETROID_AUTHORED_SCENARIOS,DETROID_BATCH_07_SCENARIOS} from '../lib/detroid/scenarios/index.ts';

const canonical=['trust','capacity','budget','risk','evidence'];

test('narrative metric metadata covers exactly the engine keys used in all 24 scenarios',()=>{
 assert.deepEqual(Object.keys(DETROID_NARRATIVE_METRICS).sort(),canonical.slice().sort());
 assert.equal(DETROID_AUTHORED_SCENARIOS.length,24);
 for(const [position,s] of DETROID_AUTHORED_SCENARIOS.entries()){
  for(const [key,value] of Object.entries(s.initial)){
   assert.ok(isDetroidNarrativeMetricKey(key),'unknown initial metric '+position+':'+key);
   assert.ok(Number.isFinite(value));
  }
  for(const node of s.nodes)for(const choice of node.choices){
   for(const [key,value] of Object.entries(choice.delta)){
    assert.ok(isDetroidNarrativeMetricKey(key),'unknown choice metric '+key);
    assert.ok(Number.isFinite(value));
   }
   for(const effect of choice.later??[])for(const [key,value] of Object.entries(effect.delta)){
    assert.ok(isDetroidNarrativeMetricKey(key),'unknown deferred metric '+key);
    assert.ok(Number.isFinite(value));
   }
  }
 }
});

test('metric policy forbids treating fictional story balances as percentages or accreditation',()=>{
 assert.equal(DETROID_NARRATIVE_METRIC_POLICY.bounds,'signed_unbounded');
 assert.equal(DETROID_NARRATIVE_METRIC_POLICY.normalizedTo100,false);
 assert.equal(DETROID_NARRATIVE_METRIC_POLICY.percentage,false);
 assert.equal(DETROID_NARRATIVE_METRIC_POLICY.grade,false);
 assert.equal(DETROID_NARRATIVE_METRIC_POLICY.evaluatesPerson,false);
 assert.equal(DETROID_NARRATIVE_METRIC_POLICY.grantsJobOrPromotion,false);
 assert.equal(DETROID_NARRATIVE_METRIC_POLICY.awardsCredential,false);
 assert.equal(DETROID_NARRATIVE_METRIC_POLICY.generatesRealMoney,false);
 assert.equal(typeof DETROID_NARRATIVE_METRIC_POLICY.unit,'string');
});

test('metric labels explain fictionality and contextual meanings including negative results',()=>{
 for(const definition of Object.values(DETROID_NARRATIVE_METRICS)){
  assert.ok(definition.labelEs.length>10);
  assert.ok(definition.meaningEs.length>50);
  assert.ok(definition.negativeMeaningEs.length>45);
 }
 assert.match(DETROID_NARRATIVE_METRICS.capacity.negativeMeaningEs,/déficit|sobrecarga/i);
 assert.match(DETROID_NARRATIVE_METRICS.risk.negativeMeaningEs,/mitigación/i);
 assert.match(DETROID_NARRATIVE_METRICS.evidence.meaningEs,/nivel profesional/i);
 assert.match(DETROID_NARRATIVE_METRICS.budget.meaningEs,/MXN/);
});

test('guard uses own known keys and rejects prototype pollution lookups',()=>{
 assert.equal(isDetroidNarrativeMetricKey('evidence'),true);
 assert.equal(isDetroidNarrativeMetricKey('risk'),true);
 for(const key of ['score','competency','jobFit','salary','constructor','prototype','__proto__','toString']){
  assert.equal(isDetroidNarrativeMetricKey(key),false);
 }
});

test('integrator must expect both negative and above-100 terminal balances without clipping',()=>{
 // Chapter 22 is intentionally long enough to have signed deficits and
 // accumulation beyond 100. Enumeration validates raw deltas and later effects.
 const s=DETROID_BATCH_07_SCENARIOS[2];
 const nodes=new Map(s.nodes.map(node=>[node.id,node]));
 let routes=0,negativeCapacity=0,negativeRisk=0,above100Evidence=0;
 function walk(at,metrics,pending){
  const node=nodes.get(at);
  assert.ok(node);
  if(node.terminal){
   routes++;
   assert.equal(pending.length,0,'no delayed consequence left behind');
   if(metrics.capacity<0)negativeCapacity++;
   if(metrics.risk<0)negativeRisk++;
   if(metrics.evidence>100)above100Evidence++;
   assert.ok(Object.values(metrics).every(Number.isFinite));
   return;
  }
  for(const choice of node.choices){
   const updated={...metrics};
   for(const [key,value] of Object.entries(choice.delta))updated[key]+=value;
   const all=[...pending,...(choice.later??[])];
   for(const effect of all.filter(effect=>effect.at===choice.next)){
    for(const [key,value] of Object.entries(effect.delta))updated[key]+=value;
   }
   walk(choice.next,updated,all.filter(effect=>effect.at!==choice.next));
  }
 }
 walk(s.start,{...s.initial},[]);
 assert.equal(routes,8544);
 assert.ok(negativeCapacity>0,'fictional capacity can be in deficit');
 assert.ok(negativeRisk>0,'fictional risk may reflect net mitigation');
 assert.ok(above100Evidence>0,'fictional evidence is not a percentage');
});

test('metric metadata is a dedicated presentation contract, not a scenario or scoring service',()=>{
 assert.ok(!Object.hasOwn(DETROID_NARRATIVE_METRIC_POLICY,'score'));
 assert.ok(!Object.hasOwn(DETROID_NARRATIVE_METRIC_POLICY,'level'));
 assert.ok(!Object.hasOwn(DETROID_NARRATIVE_METRIC_POLICY,'gradeThresholds'));
 assert.ok(!Object.hasOwn(DETROID_NARRATIVE_METRICS,'employeeScore'));
});

test('server currently resolves only the original sandbox scenario and not 23 unreleased candidates',()=>{
 const source=readFileSync(new URL('../lib/detroid/server.ts',import.meta.url),'utf8');
 assert.match(source,/import \{FIRST_CHAPTER\} from ['"]\.\/campaign['"]/);
 assert.match(source,/personalChapterEntitled\(identity,id,version\)\?runtimeChapter\(id,version\):null/);
 assert.match(source,/detroidEnabled\(\)/);
 assert.doesNotMatch(source,/DETROID_AUTHORED_SCENARIOS|DETROID_BATCH_\d\d_SCENARIOS|from ['"]\.\/scenarios\/index/);
});
