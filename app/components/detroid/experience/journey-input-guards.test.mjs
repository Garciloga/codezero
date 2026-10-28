import test from 'node:test';
import assert from 'node:assert/strict';
import {validSimulatedCompanyName,sanitizedJourneyMetrics,validStageCounts,validJourneyMetricId} from './journey-input-guards.ts';

test('company label accepts normalized Spanish and supplementary Unicode',()=>{
 for(const name of ['Compañía simulada','Empresa 42','Equipo 🚀','A'.repeat(80)])
  assert.equal(validSimulatedCompanyName(name),true,name);
});
test('company name rejects empty, trimmed and noncanonical strings',()=>{
 for(const name of ['', ' ', ' Empresa','Empresa ', 'Cafe\u0301'])
  assert.equal(validSimulatedCompanyName(name),false,JSON.stringify(name));
});
test('company name rejects directional spoofing, formatting and control characters',()=>{
 for(const name of ['A\u202eB','A\u200bB','A\nB','A\tB','<Empresa>','A>B'])
  assert.equal(validSimulatedCompanyName(name),false,JSON.stringify(name));
});
test('company name enforces 80 codepoints rather than UTF16 units',()=>{
 assert.equal(validSimulatedCompanyName('🚀'.repeat(80)),true);
 assert.equal(validSimulatedCompanyName('🚀'.repeat(81)),false);
});
test('finite metrics clone does not retain original object identity',()=>{
 const input={trust:1,value:-2},out=sanitizedJourneyMetrics(input);
 assert.deepEqual(out,input);
 assert.notStrictEqual(out,input);
 input.trust=900;
 assert.equal(out.trust,1);
});
test('reserved metric IDs never become prototype or constructor fields',()=>{
 for(const name of ['__proto__','constructor','prototype']){
  const input=Object.fromEntries([[name,4]]);
  assert.equal(sanitizedJourneyMetrics(input),null,name);
 }
 assert.equal({}.polluted,undefined);
});
test('metric payload rejects non-finite, booleans, strings and arrays',()=>{
 for(const input of [{trust:Infinity},{trust:NaN},{trust:'1'},{trust:true},[1],null])
  assert.equal(sanitizedJourneyMetrics(input),null,JSON.stringify(input));
});
test('metrics reject inherited members and unexpected key names',()=>{
 const input=Object.create({secret:1});input.trust=2;
 assert.equal(sanitizedJourneyMetrics(input),null);
 assert.equal(sanitizedJourneyMetrics({'bad.key':1}),null);
});
test('metrics support signed decimal and empty maps without assuming success scores',()=>{
 assert.deepEqual(sanitizedJourneyMetrics({trust:-2.75,value:0}),{trust:-2.75,value:0});
 assert.deepEqual(sanitizedJourneyMetrics({}),{});
});
test('stage counts allow unknown portions without fabricating a percentage',()=>{
 assert.equal(validStageCounts(null,null),true);
 assert.equal(validStageCounts(null,10),true);
 assert.equal(validStageCounts(2,null),true);
});
test('stage counts permit coherent finite numerator and denominator',()=>{
 for(const pair of [[0,10],[5,10],[10,10]])
  assert.equal(validStageCounts(...pair),true,String(pair));
});
test('stage counts reject invalid denominators and completion > total',()=>{
 for(const pair of [[0,0],[11,10],[-1,10],[1,-1],[Infinity,10],[1,NaN],[1.5,10],[3,2]])
  assert.equal(validStageCounts(...pair),false,String(pair));
});

test('shared metric ID validator accepts engine-valid identifier names',()=>{
 for(const key of ['trust','engagement_1','Metric-42','A'.repeat(100)])
  assert.equal(validJourneyMetricId(key),true,key);
});
test('shared metric ID validator rejects prototype and constructor identifiers',()=>{
 for(const key of ['__proto__','constructor','prototype'])
  assert.equal(validJourneyMetricId(key),false,key);
});
test('shared metric ID validator rejects unsupported identifiers',()=>{
 for(const key of ['','a.b',' two','x y','éxito','a'.repeat(101),null,undefined,7])
  assert.equal(validJourneyMetricId(key),false,String(key));
});
test('comparison and journey metric identifiers use the same reserved field rule',()=>{
 for(const key of ['__proto__','constructor','prototype']){
  assert.equal(validJourneyMetricId(key),false);
  assert.equal(sanitizedJourneyMetrics(Object.fromEntries([[key,1]])),null);
 }
});
