import test from 'node:test';
import assert from 'node:assert/strict';
import {publicMetricNames} from './metric-names-public.ts';

const metrics=()=>[{metric:'trust'},{metric:'value'}];
test('keeps only labels for metrics in authorized comparison',()=>{
 const actual=publicMetricNames(metrics(),{trust:'Confianza',value:'Valor',
  ownerEmail:'private@example.test',other:'NOT_AUTHORIZED'});
 assert.deepEqual(actual,{trust:'Confianza',value:'Valor'});
 assert.ok(!JSON.stringify(actual).includes('private@example.test'));
});
test('returns no metadata when comparison is unavailable or names absent',()=>{
 assert.equal(publicMetricNames(null,{trust:'Trust'}),undefined);
 assert.equal(publicMetricNames(metrics(),undefined),undefined);
});
test('rejects inherited or prototype-bearing label objects',()=>{
 assert.equal(publicMetricNames(metrics(),Object.create({trust:'PRIVATE'})),undefined);
 assert.equal(publicMetricNames(metrics(),['Trust']),undefined);
});
test('does not evaluate untrusted getters on a label',()=>{
 const names={value:'Valor'};Object.defineProperty(names,'trust',{enumerable:true,get(){
  throw new Error('getter should not be called');
 }});
 assert.doesNotThrow(()=>publicMetricNames(metrics(),names));
 assert.deepEqual(publicMetricNames(metrics(),names),{value:'Valor'});
});
test('rejects labels with HTML-like markup and directional control characters',()=>{
 const safe=publicMetricNames(metrics(),{trust:'<private>',value:'\u202eVisible'});
 assert.equal(safe,undefined);
});
test('ignores invalid, reserved and duplicate metric keys',()=>{
 const rows=[{metric:'__proto__'},{metric:'constructor'},{metric:'trust'},{metric:'trust'}];
 const result=publicMetricNames(rows,{trust:'Confianza'});
 assert.deepEqual(result,{trust:'Confianza'});
});
test('does not mutate source labels or metric objects',()=>{
 const original={trust:'Trust',value:'Value'};const list=metrics();
 const before=JSON.stringify([original,list]);
 publicMetricNames(list,original);
 assert.equal(JSON.stringify([original,list]),before);
});
test('rejects oversize or blank names but keeps valid other labels',()=>{
 const out=publicMetricNames(metrics(),{trust:' '.repeat(3),value:'Value'});
 assert.deepEqual(out,{value:'Value'});
 assert.equal(publicMetricNames(metrics(),{trust:'X'.repeat(101)}),undefined);
});
test('output is a detached serializable plain object',()=>{
 const input={trust:'Trust',value:'Value'},out=publicMetricNames(metrics(),input);
 input.trust='CHANGED';
 assert.equal(out.trust,'Trust');
 assert.equal(Object.getPrototypeOf(out),Object.prototype);
});
