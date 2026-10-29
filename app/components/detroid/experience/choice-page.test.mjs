import test from 'node:test';
import assert from 'node:assert/strict';
import {projectChoicePage, CHOICE_PAGE_SIZE} from './choice-page.ts';
const choices = Array.from({length:1000},(_,i)=>({id:`c${i}`,label:`Autorizada ${i}`,next:`PRIVATE_${i}`,delta:{risk:999}}));
test('large authorized lists are bounded to at most six labels',()=>{
 const p=projectChoicePage(choices,0);
 assert.equal(CHOICE_PAGE_SIZE,6);assert.equal(p.items.length,6);
 assert.equal(p.total,1000);assert.equal(p.pages,167);assert.equal(p.start,0);assert.equal(p.end,6);
});
test('middle and last pages have stable indices and totals',()=>{
 const mid=projectChoicePage(choices,9);assert.equal(mid.items[0].id,'c54');assert.equal(mid.end,60);
 const last=projectChoicePage(choices,166);assert.equal(last.items.length,4);assert.equal(last.start,996);assert.equal(last.end,1000);
 assert.equal(last.hasNext,false);assert.equal(last.hasPrevious,true);
});
test('copies only id/label; no future path, effects or private fields',()=>{
 const p=projectChoicePage(choices,0);assert.deepEqual(p.items[0],{id:'c0',label:'Autorizada 0'});
 assert.ok(!JSON.stringify(p).includes('PRIVATE_'));assert.ok(!JSON.stringify(p).includes('999'));
});
test('empty and absent inputs are render-safe',()=>{
 for(const data of [[],null,undefined]){const p=projectChoicePage(data,44);assert.equal(p.total,0);assert.equal(p.items.length,0);assert.equal(p.page,0);assert.equal(p.pages,1);assert.equal(p.hasNext,false);}
});
test('invalid page indices clamp without overflow',()=>{
 for(const input of [-1,NaN,Infinity,1.5])assert.equal(projectChoicePage(choices,input).page,0);
 assert.equal(projectChoicePage(choices,999999).page,166);
});
test('untrusted page size cannot create an unbounded render',()=>{
 assert.equal(projectChoicePage(choices,0,999999).items.length,12);
 assert.equal(projectChoicePage(choices,0,-1).items.length,1);
 assert.equal(projectChoicePage(choices,0,NaN).items.length,6);
});
test('one-page lists do not show pagination arrows',()=>{
 const p=projectChoicePage([{id:'a',label:'A'}],0);
 assert.deepEqual([p.pages,p.hasPrevious,p.hasNext,p.start,p.end],[1,false,false,0,1]);
});
test('page progression never accesses an item beyond allowed list',()=>{
 const p=projectChoicePage(choices,166);assert.equal(p.items.at(-1).id,'c999');
 assert.equal(p.items.find(c=>c.id==='c1000'),undefined);
});
