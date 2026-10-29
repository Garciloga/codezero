import test from 'node:test';
import assert from 'node:assert/strict';
import {projectPresentedChoicePage} from './choice-presentation.ts';
const sample=Array.from({length:16},(_,i)=>({id:'choice_'+i,label:'Known option '+i,next:'SECRET_FUTURE_'+i}));
test('authorized visible choices keep existing bounded six-item page',()=>{
 const page=projectPresentedChoicePage(sample,0,true,true);
 assert.deepEqual([page.total,page.items.length,page.pages],[16,6,3]);
});
test('hiding choices removes all labels from the inspector presentation',()=>{
 const page=projectPresentedChoicePage(sample,0,true,false);
 assert.deepEqual([page.total,page.page,page.items.length],[0,0,0]);
 assert.ok(!JSON.stringify(page).includes('Known option'));
});
test('hidden options also reset a previously high page to the empty page',()=>{
 const page=projectPresentedChoicePage(sample,2,true,false);
 assert.equal(page.page,0);assert.equal(page.hasNext,false);
});
test('historical selection cannot show current options even if user preference is visible',()=>{
 const page=projectPresentedChoicePage(sample,0,false,true);
 assert.equal(page.total,0);assert.equal(page.items.length,0);
});
test('future transitions never enter the rendered page even in visible mode',()=>{
 const page=projectPresentedChoicePage(sample,0,true,true);
 assert.deepEqual(page.items[0],{id:'choice_0',label:'Known option 0'});
 assert.ok(!JSON.stringify(page).includes('SECRET_FUTURE'));
});
test('restoring visibility returns to the explicitly requested authorized page',()=>{
 const page=projectPresentedChoicePage(sample,1,true,true);
 assert.deepEqual([page.start,page.end,page.items[0].label],[6,12,'Known option 6']);
});
test('empty and unavailable choices never invent labels',()=>{
 for(const input of [[],null,undefined]){
  const page=projectPresentedChoicePage(input,7,true,true);
  assert.deepEqual([page.total,page.page,page.items.length],[0,0,0]);
 }
});
test('presentation does not mutate a frozen authorized source',()=>{
 const input=Object.freeze([Object.freeze({id:'safe',label:'Already known'})]);
 assert.deepEqual(projectPresentedChoicePage(input,0,true,true).items,[{id:'safe',label:'Already known'}]);
});
test('huge current labels remain bounded by existing projection contract',()=>{
 const many=Array.from({length:1000},(_,i)=>({id:String(i),label:'Visible '+i}));
 assert.equal(projectPresentedChoicePage(many,300,true,true).items.length<=6,true);
 assert.equal(projectPresentedChoicePage(many,300,true,true).page,166);
});
