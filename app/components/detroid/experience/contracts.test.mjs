import test from 'node:test';
import assert from 'node:assert/strict';
import {summarizeJourney, verifiedStageProgress} from './contracts.ts';

const sample = {current:'n2',finished:false,choices:[{id:'a',label:'A'},{id:'b',label:'B'}],nodes:[
  {id:'n1',title:'Primera',status:'visited',decision:{sequence:1}},
  {id:'n2',title:'Actual',status:'current',decision:null},
]};
test('only already-recorded decisions count; no inferred completion percentage', () => {
  assert.deepEqual(summarizeJourney(sample), {recordedDecisions:1,availableChoices:2,currentTitle:'Actual',finished:false,completionPercentage:null});
});
test('completed attempt has no pending choices, still no chapter percentage', () => {
  const result=summarizeJourney({...sample,finished:true});
  assert.equal(result.availableChoices,0);
  assert.equal(result.completionPercentage,null);
});
test('does not count duplicated replay sequence as another decision', () => {
  const repeated={...sample,nodes:[sample.nodes[0],sample.nodes[0],sample.nodes[1]]};
  assert.equal(summarizeJourney(repeated).recordedDecisions,1);
});
test('only coherent authorized campaign totals produce a percentage', () => {
  const stage={source:'authorized_campaign',title:'Etapa 2',completedSteps:1,totalSteps:4};
  assert.deepEqual(verifiedStageProgress(stage),{completed:1,total:4,percent:25});
  for(const bad of [null,{...stage,totalSteps:0},{...stage,completedSteps:5},{...stage,completedSteps:-1},{...stage,totalSteps:null},{...stage,completedSteps:1.5},{...stage,source:'demo'}])
    assert.equal(verifiedStageProgress(bad),null);
});
test('no future-node or hidden-scenario data is derived from journey', () => {
  const data=summarizeJourney(sample);
  assert.equal(Object.hasOwn(data,'nodes'),false);
  assert.equal(Object.hasOwn(data,'unvisited'),false);
  assert.equal(Object.hasOwn(data,'competencyLevel'),false);
});
