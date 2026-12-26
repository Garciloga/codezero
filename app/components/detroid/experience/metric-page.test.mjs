import test from 'node:test';
import assert from 'node:assert/strict';
import {projectMetricPage,METRIC_PAGE_SIZE} from './metric-page.ts';
const rows=Array.from({length:128},(_,i)=>({metric:'m'+i,before:i,after:i+1,change:1,private:'FUTURE_'+i}));
test('presents a maximum of twelve authorized metrics at once',()=>{
 const p=projectMetricPage(rows,0);assert.equal(METRIC_PAGE_SIZE,12);assert.equal(p.total,128);
 assert.equal(p.items.length,12);assert.equal(p.pages,11);assert.equal(p.hasNext,true);
});
test('returns correct middle and last pages without missing known metrics',()=>{
 const middle=projectMetricPage(rows,5),last=projectMetricPage(rows,10);
 assert.equal(middle.items[0].metric,'m60');assert.equal(middle.end,72);
 assert.equal(last.items.length,8);assert.equal(last.items.at(-1).metric,'m127');assert.equal(last.hasNext,false);
});
test('empty and absent rows have no invented values or navigation',()=>{
 for(const input of [[],null,undefined]){
  const p=projectMetricPage(input,10);assert.deepEqual([p.total,p.page,p.pages,p.items.length],[0,0,1,0]);
 }
});
test('invalid page requests are clamped',()=>{
 for(const input of [-1,NaN,Infinity,1.4])assert.equal(projectMetricPage(rows,input).page,0);
 assert.equal(projectMetricPage(rows,999).page,10);
});
test('clones only known fields, never private metadata',()=>{
 const result=projectMetricPage(rows,0);
 assert.deepEqual(result.items[0],{metric:'m0',before:0,after:1,change:1});
 assert.ok(!JSON.stringify(result).includes('FUTURE_'));
});
test('missing metric snapshots remain null and are not zero-filled',()=>{
 const p=projectMetricPage([{metric:'risk',before:null,after:2,change:null}],0);
 assert.equal(p.items[0].before,null);assert.equal(p.items[0].change,null);
});
test('frozen input remains untouched',()=>{
 const row=Object.freeze({metric:'risk',before:3,after:0,change:-3});
 const input=Object.freeze([row]);assert.deepEqual(projectMetricPage(input,0).items[0],row);
});
test('a single page needs no pager',()=>{
 const p=projectMetricPage(rows.slice(0,8),0);
 assert.equal(p.pages,1);assert.equal(p.hasPrevious,false);assert.equal(p.hasNext,false);
});
test('page ranges are nonoverlapping and cover every authorized row',()=>{
 const all=Array.from({length:11},(_,page)=>projectMetricPage(rows,page).items.map(v=>v.metric)).flat();
 assert.equal(new Set(all).size,128);assert.equal(all.length,128);
});
