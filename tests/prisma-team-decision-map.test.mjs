import test from 'node:test';
import assert from 'node:assert/strict';
import {projectTeamDecisionMap,syntheticPlannedMonthsMap} from '../lib/detroid/team-decision-map.ts';
import {MONTHLY_CATALOG} from '../lib/prisma-evolution/narrative/catalog.ts';

test('complete planned-month synthetic projection has exactly the recorded choices and eligible silhouettes',()=>{
 const result=syntheticPlannedMonthsMap();
 assert.equal(result.source,'synthetic_preview_v1');
 assert.equal(result.months.length,12);
 assert.equal(result.decisions,36);
 assert.equal(result.realNodes.length,36);
 assert.equal(result.silhouettes.length,72);
 assert.equal(result.realEdges.filter(x=>x.kind==='chosen').length,35);
 assert.equal(result.realEdges.filter(x=>x.kind==='observed_cause').length,1);
 assert.deepEqual(result.realNodes[8].observedCauseSequences,[1]);
 assert.equal(result.memberLabel,'Colaborador ficticio');
});

test('sanitized DTO contains neither rejected labels nor scenario internals',()=>{
 const snapshot=syntheticPlannedMonthsMap();
 const json=JSON.stringify(snapshot);
 for(const forbidden of [
   'HIDDEN_UNCHOSEN_A','HIDDEN_UNCHOSEN_B','HIDDEN_BLOCKED','HIDDEN_FUTURE',
   'minimumMetrics','confidence','reason','requestId','before','after',
   'scenario','delta','pending','next','phase_', 'alt_a_',
 ]){
   assert.equal(json.includes(forbidden),false,forbidden+' leaked into client payload');
 }
 assert.deepEqual(Object.keys(snapshot.silhouettes[0]).sort(),['from','id','month']);
});

test('projector rejects missing or unsorted timestamps',()=>{
 const stub={id:'demo',version:1,start:'start',initial:{quality:0},nodes:[
   {id:'start',title:'Inicio',choices:[{id:'go',label:'Go',next:'end',delta:{quality:0}}]},
   {id:'end',title:'End',terminal:true,choices:[]},
 ]};
 const command={requestId:'r1',node:'start',choice:'go',reason:'Example reason text',confidence:20,assistance:'independent'};
 const base={scenario:stub,commands:[command],memberLabel:'Persona',source:'synthetic_preview_v1'};
 assert.throws(()=>projectTeamDecisionMap({...base,recordedAt:[]}),/INVALID_TEAM_MAP_INPUT/);
 assert.throws(()=>projectTeamDecisionMap({...base,recordedAt:['not a date']}),/INVALID_TEAM_MAP_INPUT/);
});

test('each silhouette belongs to an actual, visited, eligible decision',()=>{
 const snapshot=syntheticPlannedMonthsMap();
 const realIds=new Set(snapshot.realNodes.map(n=>n.id));
 for(const silhouette of snapshot.silhouettes){
   assert.ok(realIds.has(silhouette.from));
   assert.equal(Object.hasOwn(silhouette,'title'),false);
   assert.equal(Object.hasOwn(silhouette,'choice'),false);
   assert.equal(Object.hasOwn(silhouette,'next'),false);
 }
 assert.equal(snapshot.months.length,12);
 assert.equal(snapshot.realNodes.filter(n=>n.month==='2026-10').length,3);
});

test('ineligible choices never turn into silhouettes',()=>{
 const scenario={id:'eligibility',version:1,start:'start',initial:{quality:0},nodes:[
  {id:'start',title:'Known prompt',choices:[
   {id:'taken',label:'Actual choice',next:'end',delta:{quality:1}},
   {id:'allowed',label:'SECRET_ELIGIBLE',next:'a',delta:{quality:0}},
   {id:'blocked',label:'SECRET_BLOCKED',next:'b',delta:{quality:0},minimumMetrics:{quality:9}},
  ]},
  {id:'end',title:'End',terminal:true,choices:[]},
  {id:'a',title:'SECRET_NODE_A',terminal:true,choices:[]},
  {id:'b',title:'SECRET_NODE_B',terminal:true,choices:[]},
 ]};
 const command={requestId:'x1',node:'start',choice:'taken',reason:'A suitable reason',confidence:80,assistance:'independent'};
 const projection=projectTeamDecisionMap({
  scenario,commands:[command],recordedAt:['2026-04-15T12:00:00.000Z'],
  memberLabel:'Ejemplo',source:'synthetic_preview_v1',
 });
 assert.equal(projection.silhouettes.length,1);
 assert.equal(projection.realNodes[0].choice,'Actual choice');
 assert.doesNotMatch(JSON.stringify(projection),/SECRET_|blocked|quality|taken/);
});

test('preview derives from the full implemented monthly catalog, never the seven-month mockup',()=>{
 const implemented=MONTHLY_CATALOG.filter(month=>month.status==='implemented'&&month.chapterKeys.length>0);
 const snapshot=syntheticPlannedMonthsMap();
 assert.ok(implemented.length>=12,'first 12 authored months must remain implemented');
 assert.equal(snapshot.months.length,implemented.length);
 assert.equal(snapshot.decisions,implemented.reduce((sum,month)=>sum+month.chapterKeys.length,0));
 assert.equal(snapshot.realNodes.length,snapshot.decisions);
 assert.equal(new Set(snapshot.months).size,snapshot.months.length);
 const raw=JSON.stringify(snapshot);
 for(const confidential of implemented.flatMap(month=>[...month.keyDecisions,...month.consequences])){
   assert.equal(raw.includes(confidential),false,'preview leaked editorial content');
 }
});
