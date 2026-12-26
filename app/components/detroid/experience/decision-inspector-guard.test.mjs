import test from 'node:test';
import assert from 'node:assert/strict';
import {decisionInspector} from './decision-inspector-model.ts';
import {canExposeCurrentChoiceLabels} from './choice-visibility.ts';

const journey=()=>({
 id:'attempt-1',revision:2,current:'current',finished:false,scenario:'fixture',version:1,
 nodes:[
  {id:'earlier',title:'Recorded past',status:'visited',decision:null},
  {id:'current',title:'Known current',status:'current',decision:null},
 ],
 edges:[],choices:[{id:'authorized-label',label:'Option publicly visible',
  next:'SECRET_FUTURE',delta:{risk:999}}],
});
function matchesProjection(path,index){
 const model=decisionInspector(path,index);
 const allowed=canExposeCurrentChoiceLabels(path,index);
 assert.equal(model.current,allowed);
 assert.equal(model.choices.length,allowed?1:0);
 assert.ok(!JSON.stringify(model).includes('SECRET_FUTURE'));
 assert.ok(!JSON.stringify(model).includes('999'));
}

test('inspector and canvas agree on valid undecided current node',()=>{
 matchesProjection(journey(),1);
 assert.deepEqual(decisionInspector(journey(),1).choices,[{id:'authorized-label',label:'Option publicly visible'}]);
});
test('missing decision field cannot reveal options despite falsy value',()=>{
 const path=journey();delete path.nodes[1].decision;
 matchesProjection(path,1);
});
test('explicit undefined decision cannot reveal options',()=>{
 const path=journey();path.nodes[1].decision=undefined;
 matchesProjection(path,1);
});
test('recorded current decision never reveals new options',()=>{
 const path=journey();path.nodes[1].decision={sequence:3,choice:'done',label:'Done',reason:'Known',before:{},after:{},effects:[]};
 matchesProjection(path,1);
});
test('finished journeys never reveal alternatives',()=>{
 const path=journey();path.finished=true;
 matchesProjection(path,1);
});
test('wrong current id never reveals alternatives',()=>{
 const path=journey();path.current='different';
 matchesProjection(path,1);
});
test('previous or completed status never reveals alternatives',()=>{
 for(const status of ['visited','completed']){const path=journey();path.nodes[1].status=status;matchesProjection(path,1);}
});
test('historical selection never borrows alternatives from current node',()=>{
 matchesProjection(journey(),0);
});
test('empty and missing route stay safely non-presentable',()=>{
 assert.equal(decisionInspector(null,1),null);
 const path=journey();path.nodes=[];assert.equal(decisionInspector(path,0),null);
});
