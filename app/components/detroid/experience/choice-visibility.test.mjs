import test from 'node:test';
import assert from 'node:assert/strict';
import {canExposeCurrentChoiceLabels} from './choice-visibility.ts';
const fixture=()=>({finished:false,current:'step2',nodes:[
 {id:'step1',status:'visited',decision:{sequence:1}},
 {id:'step2',status:'current',decision:null},
]});
test('current undecided node can present only authorized labels',()=>{
 assert.equal(canExposeCurrentChoiceLabels(fixture(),1),true);
});
test('historical selection must never show current options',()=>{
 assert.equal(canExposeCurrentChoiceLabels(fixture(),0),false);
});
test('finished attempts hide choices even if node still says current',()=>{
 const path=fixture();path.finished=true;
 assert.equal(canExposeCurrentChoiceLabels(path,1),false);
});
test('wrong current ID hides available labels',()=>{
 const path=fixture();path.current='another';
 assert.equal(canExposeCurrentChoiceLabels(path,1),false);
});
test('recorded current decision hides choices',()=>{
 const path=fixture();path.nodes[1].decision={sequence:2};
 assert.equal(canExposeCurrentChoiceLabels(path,1),false);
});
test('completed or visited terminal statuses hide current choices',()=>{
 for(const status of ['completed','visited']){const path=fixture();path.nodes[1].status=status;assert.equal(canExposeCurrentChoiceLabels(path,1),false);}
});
test('invalid selection, absent and empty journeys cannot show labels',()=>{
 for(const selected of [-1,2,NaN,Infinity,.4])assert.equal(canExposeCurrentChoiceLabels(fixture(),selected),false);
 assert.equal(canExposeCurrentChoiceLabels(null,0),false);
 assert.equal(canExposeCurrentChoiceLabels({...fixture(),nodes:[]},0),false);
});
test('undefined or omitted decision is not treated as authorized absence',()=>{
 const path=fixture();delete path.nodes[1].decision;assert.equal(canExposeCurrentChoiceLabels(path,1),false);
});
