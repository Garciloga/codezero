import test from 'node:test';
import assert from 'node:assert/strict';
import {projectObservedEffectsPage,OBSERVED_EFFECT_PAGE_SIZE} from './observed-effects-page.ts';
const sample=Array.from({length:4096},(_,i)=>({key:'effect-'+i,causeSequence:i+1,
 observedSequence:i+1,delta:[{metric:'risk',value:i}],secret:'PRIVATE_OUTCOME_'+i}));
test('limits large authorized effect lists to four at a time',()=>{
 const p=projectObservedEffectsPage(sample,0);
 assert.equal(OBSERVED_EFFECT_PAGE_SIZE,4);assert.equal(p.items.length,4);
 assert.equal(p.total,4096);assert.equal(p.pages,1024);assert.equal(p.hasNext,true);
});
test('middle and final page preserve exact authorized sequence',()=>{
 const middle=projectObservedEffectsPage(sample,8);
 assert.equal(middle.items[0].key,'effect-32');assert.equal(middle.end,36);
 const final=projectObservedEffectsPage(sample,1023);
 assert.equal(final.items[3].key,'effect-4095');assert.equal(final.hasNext,false);
});
test('empty and absent input cannot fabricate an effect',()=>{
 for(const x of [[],null,undefined]){const p=projectObservedEffectsPage(x,99);
  assert.deepEqual([p.total,p.page,p.pages,p.items.length],[0,0,1,0]);}
});
test('out of range and invalid page requests are safely clamped',()=>{
 for(const input of [-20,NaN,Infinity,1.5])assert.equal(projectObservedEffectsPage(sample,input).page,0);
 assert.equal(projectObservedEffectsPage(sample,9999).page,1023);
});
test('clones only public inspector fields, never private outcome metadata',()=>{
 const p=projectObservedEffectsPage(sample,0);
 assert.deepEqual(p.items[0],{key:'effect-0',causeSequence:1,observedSequence:1,delta:[{metric:'risk',value:0}]});
 assert.ok(!JSON.stringify(p).includes('PRIVATE_OUTCOME'));
});
test('pages keep null recorded deltas as unknown',()=>{
 const p=projectObservedEffectsPage([{key:'unavailable',causeSequence:1,observedSequence:2,delta:[{metric:'risk',value:null}]}],0);
 assert.equal(p.items[0].delta[0].value,null);
});
test('bounds nested metric rows per effect to 128',()=>{
 const nested=Array.from({length:500},(_,i)=>({metric:'m'+i,value:i}));
 const p=projectObservedEffectsPage([{key:'big',causeSequence:1,observedSequence:2,delta:nested}],0);
 assert.equal(p.items[0].delta.length,128);
});
test('defensive snapshots do not mutate frozen recorded data',()=>{
 const row=Object.freeze({metric:'risk',value:3});
 const effect=Object.freeze({key:'f',causeSequence:1,observedSequence:2,delta:Object.freeze([row])});
 assert.equal(projectObservedEffectsPage(Object.freeze([effect]),0).items[0].delta[0].value,3);
});
test('partial last page reports exact range without duplicates',()=>{
 const list=sample.slice(0,11),p=projectObservedEffectsPage(list,2);
 assert.deepEqual([p.start,p.end,p.items.length,p.hasPrevious,p.hasNext],[8,11,3,true,false]);
 assert.equal(new Set(p.items.map(x=>x.key)).size,3);
});
test('one-page effects report no unnecessary controls',()=>{
 const p=projectObservedEffectsPage(sample.slice(0,3),0);
 assert.equal(p.pages,1);assert.equal(p.hasNext,false);assert.equal(p.hasPrevious,false);
});
