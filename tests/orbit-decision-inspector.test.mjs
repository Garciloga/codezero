import test from 'node:test';
import assert from 'node:assert/strict';
import {inspectorMetrics,decisionInspector,observedMetricRows} from '../app/components/detroid/experience/decision-inspector-model.ts';
import {publicMetricNames} from '../app/components/detroid/experience/metric-names-public.ts';
import {inspectorMetricLabel,copyForInspector} from '../app/components/detroid/experience/inspector-copy.ts';

const fixture=()=>({scenario:'qa',version:1,current:'current',finished:false,nodes:[
 {id:'first',title:'Contexto conocido',status:'visited',decision:{sequence:1,choice:'chosen',label:'Decisión registrada',reason:'Justificación autorizada',confidence:0,assistance:'independent',before:{risk:2,budget:-3},after:{risk:-1,budget:0},effects:[]}},
 {id:'second',title:'Otro contexto',status:'visited',decision:{sequence:2,choice:'next',label:'Otra decisión',reason:'Otra justificación',confidence:60,assistance:'guided',before:{risk:-1},after:{risk:1},effects:[{key:'1-0',causeSequence:1,observedSequence:2,delta:{risk:2}}]}},
 {id:'current',title:'Punto actual conocido',status:'current',decision:null},
],edges:[{from:'first',to:'second',sequence:1},{from:'second',to:'current',sequence:2}],choices:[{id:'available',label:'Opción disponible',next:'SECRET_FUTURE',delta:{risk:999}}]});

test('observed metrics preserve negative, zero and signed change without normalization',()=>{
 assert.deepEqual(inspectorMetrics({budget:-3,risk:2},{budget:0,risk:-1}),[
  {metric:'budget',before:-3,after:0,change:3},{metric:'risk',before:2,after:-1,change:-3},
 ]);
});
test('missing keys and invalid values never turn into zero measurements',()=>{
 assert.deepEqual(inspectorMetrics({risk:null,trust:1},{risk:0,capacity:NaN}),[
  {metric:'risk',before:null,after:0,change:null},{metric:'trust',before:1,after:null,change:null},{metric:'capacity',before:null,after:null,change:null},
 ]);
 assert.deepEqual(inspectorMetrics(undefined,undefined),[]);
});
test('overflow is unavailable without truncating valid snapshots',()=>{
 const [row]=inspectorMetrics({risk:-Number.MAX_VALUE},{risk:Number.MAX_VALUE});
 assert.equal(row.before,-Number.MAX_VALUE);assert.equal(row.after,Number.MAX_VALUE);assert.equal(row.change,null);
});
test('metric data accessors and forbidden names are never evaluated or displayed',()=>{
 let calls=0;const before={risk:1};Object.defineProperty(before,'trap',{enumerable:true,get(){calls++;throw Error('getter');}});
 const after=JSON.parse('{"risk":2,"__proto__":9,"constructor":8,"prototype":7}');
 const rows=inspectorMetrics(before,after);assert.equal(calls,0);assert.ok(!rows.some(r=>['__proto__','constructor','prototype'].includes(r.metric)));assert.equal(rows.find(r=>r.metric==='trap').before,null);
});
test('metric projection is bounded by the existing 128-key presentation contract',()=>{
 const metrics=Object.fromEntries(Array.from({length:500},(_,i)=>['m'+i,i]));assert.equal(inspectorMetrics(metrics,metrics).length,128);
});
test('current options include only authorized labels and no future transition metadata',()=>{
 const result=decisionInspector(fixture(),2);assert.equal(result.current,true);assert.deepEqual(result.choices,[{id:'available',label:'Opción disponible'}]);assert.ok(!JSON.stringify(result).includes('SECRET_FUTURE'));assert.equal(result.metrics.length,0);
});
test('historical selection never displays current alternatives as historical choices',()=>{
 const result=decisionInspector(fixture(),0);assert.equal(result.current,false);assert.deepEqual(result.choices,[]);assert.equal(result.risk.after,-1);
});
test('completed or mismatched current node does not reveal alternatives',()=>{
 const path=fixture();path.finished=true;assert.deepEqual(decisionInspector(path,2).choices,[]);
 path.finished=false;path.current='other';assert.deepEqual(decisionInspector(path,2).choices,[]);
});
test('observed deferred effects keep only recorded causes and the actual observation step',()=>{
 const path=fixture();path.nodes[1].decision.effects.push({key:'hidden',causeSequence:30,observedSequence:2,delta:{risk:999}},{key:'future',causeSequence:1,observedSequence:3,delta:{risk:99}});
 assert.deepEqual(decisionInspector(path,1).effects,[{key:'1-0',causeSequence:1,observedSequence:2,delta:[{metric:'risk',value:2}]}]);
});
test('inspector clones only known fields rather than arbitrary node or decision metadata',()=>{
 const path=fixture();path.nodes[0].private='SECRET_NODE';path.nodes[0].decision.private='SECRET_REVIEW';const result=decisionInspector(path,0);
 assert.ok(!JSON.stringify(result).includes('SECRET_'));assert.equal(result.decision.confidence,0);
});
test('empty and replacement histories remain safe and selection is bounded',()=>{
 assert.equal(decisionInspector(null,1),null);assert.equal(decisionInspector({...fixture(),nodes:[]},1),null);
 assert.equal(decisionInspector(fixture(),999).selected,2);assert.equal(decisionInspector(fixture(),NaN).selected,0);
});
test('server name allowlist contains observed keys only and deduplicates',()=>{
 assert.deepEqual(observedMetricRows(fixture()),[{metric:'risk'},{metric:'budget'}]);assert.deepEqual(observedMetricRows(null),[]);
});
test('metric labels reject unsafe names and do not execute getters',()=>{
 let calls=0;const names={};Object.defineProperty(names,'risk',{get(){calls++;return 'PRIVATE_LABEL';}});
 assert.equal(inspectorMetricLabel('risk','es',names),'Riesgo narrativo acumulado');assert.equal(calls,0);
 assert.equal(inspectorMetricLabel('risk','es',{risk:'<unsafe>'}),'Riesgo narrativo acumulado');
 assert.equal(inspectorMetricLabel('risk','es',{risk:'Etiqueta autorizada'}),'Etiqueta autorizada');
});
test('all supported languages contain explicit simulated, risk and unknown-association explanations',()=>{
 for(const locale of ['es','en','pt','fr']){const copy=copyForInspector(locale);for(const key of ['policy','riskNote','noSkills','noMetrics','noHistorical'])assert.ok(copy[key].length>20);}
});

test('server label sanitizer serializes only labels for the observed route metrics',()=>{
 const labels=publicMetricNames(observedMetricRows(fixture()),{risk:'Riesgo autorizado',budget:'Recursos ficticios',hidden_metric:'SECRET_FUTURE_METRIC'});
 assert.deepEqual(labels,{risk:'Riesgo autorizado',budget:'Recursos ficticios'});assert.ok(!JSON.stringify(labels).includes('SECRET_FUTURE'));
});
