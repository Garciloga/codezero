import test from 'node:test';
import assert from 'node:assert/strict';
import {loadTs} from './helpers/load-typescript.mjs';
import {readDebrief,requestExploration} from '../lib/detroid/client.ts';
import {debrief,explore} from '../lib/detroid/retrospective.ts';
import {FIRST_CHAPTER} from '../lib/detroid/campaign.ts';
import {detroidCopy} from '../lib/localization/detroid.ts';
const {presentDebrief,presentExploration}=loadTs('lib/detroid/presentation-server.ts');
const command=(node,choice,id=node)=>({node,choice,requestId:id,reason:'Revisé los hechos y sus consecuencias.',confidence:60,assistance:'independent'});
const original=[command('request','promise'),command('commitment','check'),command('review','recover')];
const id='attempt-1',revision=3;
test('localized debrief preserves causes, metrics and participant reasoning in every locale',()=>{
 const data={id,revision,...debrief(FIRST_CHAPTER,original)},before=JSON.stringify(data);
 for(const locale of ['es','en','pt','fr']){
  const result=presentDebrief(data,locale);
  assert.deepEqual(result.metrics,data.metrics);assert.deepEqual(result.observedEffects,data.observedEffects);
  assert.equal(result.decisions[0].decision.reason,original[0].reason);assert.equal(result.requiresReview,true);
  assert.equal(result.decisions.length,3);assert.equal(result.decisions[1].decision.effects[0].causeSequence,1);
  if(locale!=='es')assert.notEqual(result.decisions[0].title,data.decisions[0].title);
 }
 assert.equal(JSON.stringify(data),before);
});
test('localized branch opens only the fork and withholds outcome comparison until completion',()=>{
 for(const locale of ['es','en','pt','fr']){
  const data=presentExploration({id,revision,...explore(FIRST_CHAPTER,original,{forkSequence:1,commands:[]},true)},locale);
  assert.equal(data.journey.nodes.length,1);assert.equal(data.comparison,null);assert.equal(data.grantsIndependentEvidence,false);
  assert.ok(!JSON.stringify(data).includes('findings'));
  const copy=detroidCopy(locale);assert.equal(Object.keys(copy.analysis).length,Object.keys(detroidCopy('es').analysis).length);
 }
});
test('analysis readers reject a different original revision or identity instead of mixing snapshots',async()=>{
 const data={id,revision,...debrief(FIRST_CHAPTER,original)};
 assert.deepEqual(await readDebrief(id,revision,'fr',undefined,async(url,init)=>{
  assert.ok(url.includes('locale=fr'));assert.equal(init.cache,'no-store');assert.equal(init.credentials,'same-origin');return Response.json(data);
 }),data);
 await assert.rejects(readDebrief(id,revision,'es',undefined,async()=>Response.json({...data,revision:4})),error=>error.problem==='conflict');
 await assert.rejects(readDebrief(id,revision,'es',undefined,async()=>Response.json({...data,id:'other'})),error=>error.problem==='retry');
 await assert.rejects(readDebrief(id,revision,'es',undefined,async()=>Response.json({}, {status:401})),error=>error.problem==='access');
});
test('exploration sends only commands to its read-only contract, preserving an exact retry payload',async()=>{
 const input={forkSequence:1,commands:[command('request','investigate','alternative-1')]},bodies=[];
 const result={id,revision,...explore(FIRST_CHAPTER,original,input,true)};
 let fail=true;
 const fetcher=async(url,init)=>{
  assert.equal(url,'/api/detroid?locale=en');bodies.push(init.body);
  if(fail){fail=false;throw Error('reply lost');}return Response.json(result);
 };
 await assert.rejects(requestExploration(id,revision,input,'en',undefined,fetcher));
 assert.deepEqual(await requestExploration(id,revision,input,'en',undefined,fetcher),result);
 assert.equal(bodies[0],bodies[1]);assert.deepEqual(Object.keys(JSON.parse(bodies[0])).sort(),['action','commands','forkSequence','id']);
 await assert.rejects(requestExploration(id,revision,input,'en',undefined,async()=>Response.json({...result,grantsIndependentEvidence:true})),error=>error.problem==='retry');
 await assert.rejects(requestExploration(id,revision,input,'en',undefined,async()=>Response.json({...result,revision:4})),error=>error.problem==='conflict');
});
