import test from 'node:test';
import assert from 'node:assert/strict';
import {projectCausalPresentation} from './causal-visual.ts';
const example=()=>({nodes:[0,1,2,3].map(index=>({index})),links:[
 {from:0,to:1,kind:'path',causeSequence:null},
 {from:0,to:2,kind:'observed_cause',causeSequence:1},
 {from:1,to:3,kind:'observed_cause',causeSequence:2},
 {from:0,to:3,kind:'observed_cause',causeSequence:1}
]});
test('all mode shows only recorded causal links, not route links',()=>{
 const p=projectCausalPresentation(example(),0,'all');
 assert.equal(p.total,3);assert.equal(p.related,2);assert.deepEqual(p.connections.map(x=>[x.from,x.to]),[[0,2],[1,3],[0,3]]);
});
test('focused mode retains only links touching the selected decision',()=>{
 const p=projectCausalPresentation(example(),2,'focused');
 assert.equal(p.total,3);assert.equal(p.related,1);assert.deepEqual(p.connections.map(x=>[x.from,x.to]),[[0,2]]);
});
test('hidden mode hides lines without losing the observed count',()=>{
 const p=projectCausalPresentation(example(),0,'hidden');assert.equal(p.total,3);assert.equal(p.related,2);assert.deepEqual(p.connections,[]);
});
test('non-incident selection cannot fabricate a causal relationship',()=>{
 const p=projectCausalPresentation(example(),55,'focused');assert.deepEqual(p.connections,[]);assert.equal(p.related,0);
});
test('invalid endpoints and future/out-of-window links are discarded',()=>{
 const w=example();w.links.push({from:-1,to:2,kind:'observed_cause',causeSequence:1},
 {from:2,to:10,kind:'observed_cause',causeSequence:3},{from:3,to:1,kind:'observed_cause',causeSequence:4});
 assert.equal(projectCausalPresentation(w,0,'all').total,3);
});
test('duplicate projected causal links are deduplicated without inventing counts',()=>{
 const w=example();w.links.push({...w.links[1]});assert.equal(projectCausalPresentation(w,0,'all').total,3);
});
test('untrusted/invalid causal sequences are not rendered',()=>{
 const w=example();w.links.push({from:1,to:2,kind:'observed_cause',causeSequence:NaN},
 {from:0,to:1,kind:'observed_cause',causeSequence:0});
 assert.equal(projectCausalPresentation(w,0,'all').total,3);
});
test('empty window stays empty in all display modes',()=>{
 for(const mode of ['all','focused','hidden'])assert.deepEqual(projectCausalPresentation({nodes:[],links:[]},0,mode),{total:0,related:0,connections:[]});
});
