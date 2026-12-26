import test from 'node:test';
import assert from 'node:assert/strict';
import {choiceSelectionForNode,selectChoicePage} from './choice-selection.ts';
const initial={selected:3,page:0};
test('initial current node remains on the first page',()=>assert.deepEqual(choiceSelectionForNode(initial,3),initial));
test('current-node paging is retained without changing selection',()=>assert.deepEqual(selectChoicePage(initial,3,7),{selected:3,page:7}));
test('historical navigation resets known-option page',()=>assert.deepEqual(choiceSelectionForNode({selected:3,page:7},1),{selected:1,page:0}));
test('return to current node starts at first page, not a stale later page',()=>{
 const former=selectChoicePage(initial,3,9),older=choiceSelectionForNode(former,0);
 assert.deepEqual(choiceSelectionForNode(older,3),{selected:3,page:0});
});
test('page-change event following a node change belongs to new node',()=>{
 assert.deepEqual(selectChoicePage({selected:3,page:9},2,1),{selected:2,page:1});
});
test('invalid page numbers normalize to zero',()=>{
 for(const n of [-2,NaN,Infinity,1.5])assert.equal(selectChoicePage(initial,3,n).page,0);
});
test('malformed selected indices cannot retain previous choice pages',()=>{
 for(const n of [-3,NaN,Infinity,2.3])assert.deepEqual(choiceSelectionForNode({selected:3,page:6},n),{selected:0,page:0});
});
test('frozen state is not mutated',()=>{
 const f=Object.freeze({selected:4,page:5});
 assert.deepEqual(selectChoicePage(f,4,6),{selected:4,page:6});assert.equal(f.page,5);
});
test('rapidly visiting nodes does not resurrect old pages',()=>{
 let state=initial;
 for(const node of [2,1,2,0,3]){state=choiceSelectionForNode(state,node);state=selectChoicePage(state,node,1);}
 assert.deepEqual(state,{selected:3,page:1});
});
test('same selection preserves identity for React bailouts',()=>{
 const state={selected:4,page:2};assert.equal(choiceSelectionForNode(state,4),state);
});
