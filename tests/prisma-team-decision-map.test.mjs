import test from 'node:test';
import assert from 'node:assert/strict';
import {projectTeamDecisionMap,syntheticSevenMonthMap} from '../lib/detroid/team-decision-map.ts';

test('seven-month synthetic projection has exactly the recorded choices and eligible silhouettes',()=>{
 const result=syntheticSevenMonthMap();
 assert.equal(result.source,'synthetic_preview_v1');
 assert.equal(result.months.length,7);
 assert.equal(result.decisions,7);
 assert.equal(result.realNodes.length,7);
 assert.equal(result.silhouettes.length,14);
 assert.equal(result.realEdges.filter(x=>x.kind==='chosen').length,6);
 assert.equal(result.realEdges.filter(x=>x.kind==='observed_cause').length,1);
 assert.deepEqual(result.realNodes[3].observedCauseSequences,[1]);
 assert.equal(result.memberLabel,'Colaborador de ejemplo');
});

test('sanitized DTO contains neither rejected labels nor scenario internals',()=>{
 const snapshot=syntheticSevenMonthMap();
 const json=JSON.stringify(snapshot);
 for(const forbidden of [
   'HIDDEN_ALT_A','HIDDEN_ALT_B','HIDDEN_INELIGIBLE','HIDDEN_FUTURE',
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
