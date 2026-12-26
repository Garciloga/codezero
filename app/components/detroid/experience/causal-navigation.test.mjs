import test from 'node:test';
import assert from 'node:assert/strict';
import {recordedCausalNavigation} from './causal-navigation.ts';
const fixture=()=>({nodes:[
 {index:3,node:{title:'Recorded origin'}},
 {index:4,node:{title:'Recorded intermediate'}},
 {index:5,node:{title:'Recorded consequence'}}
],links:[
 {from:3,to:4,kind:'path',causeSequence:null},
 {from:3,to:5,kind:'observed_cause',causeSequence:4},
 {from:4,to:5,kind:'observed_cause',causeSequence:5}
]});
test('navigation exposes only observed causal relations, not recorded route paths',()=>{
 const items=recordedCausalNavigation(fixture());assert.equal(items.length,2);
 assert.deepEqual(items.map(x=>[x.from,x.to]),[[3,5],[4,5]]);
});
test('both endpoint labels come exclusively from visible authorized nodes',()=>{
 const items=recordedCausalNavigation(fixture());
 assert.equal(items[0].fromTitle,'Recorded origin');assert.equal(items[0].toTitle,'Recorded consequence');
});
test('recorded cause sequences stay attached without inventing outcomes',()=>{
 const items=recordedCausalNavigation(fixture());assert.deepEqual(items.map(x=>x.causeSequence),[4,5]);
});
test('links to unavailable earlier/future nodes are not displayed',()=>{
 const f=fixture();f.links.push(
 {from:1,to:5,kind:'observed_cause',causeSequence:2},
 {from:3,to:7,kind:'observed_cause',causeSequence:4});
 assert.equal(recordedCausalNavigation(f).length,2);
});
test('duplicates never create extra announced relationships',()=>{
 const f=fixture();f.links.push({...f.links[1]});
 assert.equal(recordedCausalNavigation(f).length,2);
});
test('invalid or reversed graph links are ignored in the accessible list',()=>{
 const f=fixture();f.links.push(
 {from:5,to:4,kind:'observed_cause',causeSequence:6},
 {from:3,to:4,kind:'observed_cause',causeSequence:NaN},
 {from:3,to:4,kind:'observed_cause',causeSequence:0});
 assert.equal(recordedCausalNavigation(f).length,2);
});
test('empty and path-only history has no causal navigation entries',()=>{
 assert.deepEqual(recordedCausalNavigation({nodes:[],links:[]}),[]);
 const f=fixture();f.links=f.links.filter(x=>x.kind==='path');
 assert.deepEqual(recordedCausalNavigation(f),[]);
});
test('non-observed metadata is not copied to presentation results',()=>{
 const f=fixture();f.nodes[0].node.secret='PRIVATE_NODE';
 f.links[1].delta={risk:9999};
 assert.ok(!JSON.stringify(recordedCausalNavigation(f)).includes('PRIVATE_NODE'));
 assert.ok(!JSON.stringify(recordedCausalNavigation(f)).includes('9999'));
});
