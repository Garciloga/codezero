import test from 'node:test';
import assert from 'node:assert/strict';
import {TREE_WINDOW_SIZE, clampTreeIndex, projectTreeWindow, indexForRecordedSequence} from './tree-projection.ts';
const fixture = (count = 15) => {
  const nodes = Array.from({length:count}, (_, i) => ({
    id:'n'+i, title:'Paso '+i, status:i===count-1?'current':'visited',
    decision:i===count-1?null:{sequence:i+1, choice:'c', label:'Decisión', reason:'Porque', confidence:65, assistance:'independent',before:{trust:i},after:{trust:i+1},effects:[]},
  }));
  return {nodes,edges:nodes.slice(0,-1).map((node,i)=>({from:node.id,to:nodes[i+1].id,sequence:i+1}))};
};
test('empty journey remains empty and bounded',()=>{
  const w=projectTreeWindow({nodes:[],edges:[]},1000);
  assert.deepEqual([w.start,w.end,w.total,w.nodes.length,w.links.length],[0,0,0,0,0]);
});
test('only bounded nodes are projected even on large records',()=>{
  const all=fixture(10000), w=projectTreeWindow(all,8000);
  assert.equal(w.nodes.length,TREE_WINDOW_SIZE);
  assert.equal(w.center,8000);
  assert.ok(w.nodes.every(({index})=>index>=w.start&&index<w.end));
  assert.ok(w.links.length<=TREE_WINDOW_SIZE-1);
});
test('selection clamps nonfinite, negative and oversized positions',()=>{
  assert.equal(clampTreeIndex(NaN,20),0);
  assert.equal(clampTreeIndex(-10,20),0);
  assert.equal(clampTreeIndex(500,20),19);
  assert.equal(clampTreeIndex(7.9,20),7);
});
test('window endpoints are stable',()=>{
  const j=fixture();
  assert.equal(projectTreeWindow(j,0).start,0);
  assert.equal(projectTreeWindow(j,14).end,15);
  assert.ok(projectTreeWindow(j,14).hasPrevious);
  assert.equal(projectTreeWindow(j,0).hasPrevious,false);
});
test('never invents a route when edge is absent or wrong',()=>{
  const j=fixture(4);
  const observed=projectTreeWindow({...j,edges:[j.edges[0],{...j.edges[1],to:'hidden'}]},0);
  assert.deepEqual(observed.links.filter(l=>l.kind==='path').map(l=>[l.from,l.to]),[[0,1]]);
});
test('causal connectors require an observed effect and visible, earlier source',()=>{
  const j=fixture(6);
  j.nodes[4].decision.effects=[{key:'1-0',causeSequence:1,observedSequence:5,delta:{trust:2}}];
  let w=projectTreeWindow(j,2);
  assert.deepEqual(w.links.filter(l=>l.kind==='observed_cause').map(l=>[l.from,l.to]),[[0,4]]);
  j.nodes[4].decision.effects.push({key:'2-0',causeSequence:3,observedSequence:2,delta:{trust:5}});
  w=projectTreeWindow(j,2);
  assert.equal(w.links.filter(l=>l.kind==='observed_cause').length,1);
});
test('causal source outside current render window yields no fabricated arrow',()=>{
  const j=fixture(15);
  j.nodes[13].decision.effects=[{key:'1-0',causeSequence:1,observedSequence:14,delta:{risk:-2}}];
  const w=projectTreeWindow(j,13);
  assert.equal(w.links.filter(l=>l.kind==='observed_cause').length,0);
  assert.equal(indexForRecordedSequence(j,1),0);
});
test('sequence navigation does not assume positions or invent unknown sequences',()=>{
  const j=fixture(3);j.nodes[0].decision.sequence=8;j.edges[0].sequence=8;
  assert.equal(indexForRecordedSequence(j,8),0);
  assert.equal(indexForRecordedSequence(j,2),1);
  assert.equal(indexForRecordedSequence(j,9),null);
});
test('untrusted window sizes never result in huge simultaneous render',()=>{
  assert.equal(projectTreeWindow(fixture(50),20,999999).nodes.length,12);
  assert.equal(projectTreeWindow(fixture(50),20,-2).nodes.length,1);
});
