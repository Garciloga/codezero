import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {traceRecordedInfluence,recordedInfluenceKey} from '../lib/enterprise-recorded-influence.ts';

const row=(sequence,month)=>({id:'r'+sequence,sequence,month,title:'Paso '+sequence,choice:'Elección '+sequence,observedCauseSequences:[]});
const sample={
 source:'authorized_individual_season_map_v1',memberLabel:'Autorizado',
 decisions:5,months:['M01','M02','M03','M04'],
 realNodes:[row(1,'M01'),row(2,'M01'),row(3,'M02'),row(4,'M03'),row(5,'M04')],
 realEdges:[
  {from:'r1',to:'r2',kind:'chosen'},
  {from:'r1',to:'r3',kind:'observed_cause'},
  {from:'r3',to:'r5',kind:'observed_cause'},
  {from:'r2',to:'r4',kind:'chronological'},
  {from:'r1',to:'r3',kind:'observed_cause'},
 ],silhouettes:[{id:'s1',from:'r1',month:'M01'}],
};
test('trace only recorded observed-cause effects across months and preserve deterministic order',()=>{
 const result=traceRecordedInfluence(sample,'r3');
 assert.deepEqual(result.directBefore.map(x=>x.id),['r1']);
 assert.deepEqual(result.directAfter.map(x=>x.id),['r5']);
 assert.deepEqual(result.earlier.map(x=>x.id),['r1']);
 assert.deepEqual(result.later.map(x=>x.id),['r5']);
 assert.equal(result.crossMonthLinks,2);
 assert.deepEqual(result.relatedLinks,[recordedInfluenceKey('r1','r3'),recordedInfluenceKey('r3','r5')]);
 assert.ok(!result.relatedIds.includes('r2'));
});
test('transitive impact shows recorded chains, without converting chronological adjacency into a cause',()=>{
 const trace=traceRecordedInfluence(sample,'r1');
 assert.deepEqual(trace.later.map(x=>x.id),['r3','r5']);
 assert.deepEqual(trace.directAfter.map(x=>x.id),['r3']);
 assert.equal(trace.crossMonthLinks,2);
 assert.deepEqual(trace.earlier,[]);
});
test('other member and missing node are never inferred, nor are rejected / future links',()=>{
 const unsafe={...sample,realEdges:[
  ...sample.realEdges,
  {from:'r4',to:'r2',kind:'observed_cause'},
  {from:'r5',to:'r1',kind:'observed_cause'},
  {from:'r3',to:'r3',kind:'observed_cause'},
  {from:'r2',to:'secret',kind:'observed_cause'},
  {from:'outside',to:'r4',kind:'observed_cause'},
 ]};
 assert.deepEqual(traceRecordedInfluence(unsafe,'r3'),traceRecordedInfluence(sample,'r3'));
 assert.equal(traceRecordedInfluence(unsafe,'other-person').focusId,null);
 assert.equal(traceRecordedInfluence(unsafe,null).relatedIds.length,0);
});
test('renderer uses only authorized snapshots; clickable prior and later steps and real filters are present',()=>{
 const ui=readFileSync(new URL('../app/components/prisma-team-decision-map/team-decision-map.tsx',import.meta.url),'utf8');
 const css=readFileSync(new URL('../app/components/prisma-team-decision-map/team-decision-map.module.css',import.meta.url),'utf8');
 assert.match(ui,/traceRecordedInfluence\(snapshot,selected\?\.id\?\?null\)/);
 assert.match(ui,/Cadena del paso/);
 assert.match(ui,/Efectos entre meses/);
 assert.match(ui,/influence\.directBefore\.map/);
 assert.match(ui,/influence\.directAfter\.map/);
 assert.match(ui,/onClick=\{\(\)=>seeDecision\(node\.id\)\}/);
 assert.match(ui,/edge\.kind==='observed_cause'&&showCausal/);
 assert.doesNotMatch(ui,/DEMO_CAUSAL_NODES|demoCausalSignals|createAdminSupabase/);
 assert.match(css,/\.edgeModes/);
 assert.match(css,/@media\(max-width:560px\)/);
});
