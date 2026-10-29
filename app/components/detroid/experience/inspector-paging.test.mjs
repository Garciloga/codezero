import test from 'node:test';
import assert from 'node:assert/strict';
import {pagesForSelectedNode,selectInspectorPage} from './inspector-paging.ts';
const initial={selected:9,metricsPage:0,effectsPage:0};
test('same node preserves page position without causing a new state object',()=>{
 const x=selectInspectorPage(initial,9,'metricsPage',5);
 assert.equal(pagesForSelectedNode(x,9),x);
});
test('metric paging does not affect observed-effect paging',()=>{
 const x=selectInspectorPage(initial,9,'metricsPage',6);
 assert.deepEqual(x,{selected:9,metricsPage:6,effectsPage:0});
});
test('observed-effect paging does not affect metric paging',()=>{
 const x=selectInspectorPage(initial,9,'metricsPage',3);
 assert.deepEqual(selectInspectorPage(x,9,'effectsPage',7),{selected:9,metricsPage:3,effectsPage:7});
});
test('selecting a new node resets both page lists',()=>{
 const old={selected:9,metricsPage:11,effectsPage:1023};
 assert.deepEqual(pagesForSelectedNode(old,8),{selected:8,metricsPage:0,effectsPage:0});
});
test('returning to a former node never resurrects old page indexes',()=>{
 let p=selectInspectorPage(initial,9,'metricsPage',7);
 p=selectInspectorPage(p,9,'effectsPage',20);
 p=pagesForSelectedNode(p,10);
 p=pagesForSelectedNode(p,9);
 assert.deepEqual(p,{selected:9,metricsPage:0,effectsPage:0});
});
test('page event for a different selected node resets other pager atomically',()=>{
 const p=selectInspectorPage({selected:8,metricsPage:5,effectsPage:8},4,'effectsPage',2);
 assert.deepEqual(p,{selected:4,metricsPage:0,effectsPage:2});
});
test('bad page requests are neutral and cannot produce negative indices',()=>{
 for(const value of [-1,NaN,Infinity,.5])assert.equal(selectInspectorPage(initial,9,'metricsPage',value).metricsPage,0);
});
test('bad selected index is never persisted',()=>{
 for(const selected of [-1,NaN,Infinity,2.1]){
  assert.deepEqual(pagesForSelectedNode(initial,selected),{selected:0,metricsPage:0,effectsPage:0});
 }
});
test('pure operations never mutate frozen existing state',()=>{
 const frozen=Object.freeze({selected:2,metricsPage:3,effectsPage:4});
 const next=selectInspectorPage(frozen,2,'effectsPage',5);
 assert.deepEqual(next,{selected:2,metricsPage:3,effectsPage:5});
 assert.equal(frozen.effectsPage,4);
});
test('rapid sequence of selection and page navigation remains deterministic',()=>{
 let state=initial;
 for(const selected of [4,3,12,1,9]){
  state=pagesForSelectedNode(state,selected);
  state=selectInspectorPage(state,selected,'metricsPage',1);
 }
 assert.deepEqual(state,{selected:9,metricsPage:1,effectsPage:0});
});
