import test from 'node:test';
import assert from 'node:assert/strict';
import {sameVisibleTreeArea} from './visible-tree-area.ts';
const box=(left=0,top=0,width=320,height=400)=>({left,top,width,height});
test('identical measured areas are equal',()=>assert.equal(sameVisibleTreeArea(box(),box()),true));
test('subpixel browser scroll noise does not cause re-render',()=>{
 assert.equal(sameVisibleTreeArea(box(),box(.1,.2,320.05,399.9)),true);
});
test('meaningful horizontal scroll is retained',()=>{
 assert.equal(sameVisibleTreeArea(box(),box(1,0)),false);
});
test('meaningful vertical scroll is retained',()=>{
 assert.equal(sameVisibleTreeArea(box(),box(0,1)),false);
});
test('viewport resize and zoom dimensions trigger update',()=>{
 assert.equal(sameVisibleTreeArea(box(),box(0,0,321,400)),false);
 assert.equal(sameVisibleTreeArea(box(),box(0,0,320,403)),false);
});
test('invalid or nonfinite values never compare equal',()=>{
 assert.equal(sameVisibleTreeArea(box(NaN),box(NaN)),false);
 assert.equal(sameVisibleTreeArea(box(Infinity),box(Infinity)),false);
 assert.equal(sameVisibleTreeArea(box(),box(),NaN),false);
});
test('caller can choose strict zero tolerance',()=>{
 assert.equal(sameVisibleTreeArea(box(),box(.1),0),false);
 assert.equal(sameVisibleTreeArea(box(),box(),0),true);
});
test('frozen scroll records are never modified',()=>{
 const a=Object.freeze(box()),b=Object.freeze(box(.1));
 assert.equal(sameVisibleTreeArea(a,b),true);
 assert.deepEqual(a,box());
});
test('negative tolerance is rejected, rather than suppressing valid updates',()=>{
 assert.equal(sameVisibleTreeArea(box(),box(),-1),false);
});
