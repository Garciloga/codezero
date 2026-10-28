import test from 'node:test';
import assert from 'node:assert/strict';
import {beginCanvasPan,moveCanvasPan,finishCanvasPan} from './canvas-pan.ts';
const start=()=>beginCanvasPan(7,120,80,300,200);
test('captures the exact starting pointer identity and scroll position',()=>{
 assert.deepEqual(start(),{pointerId:7,x:120,y:80,left:300,top:200});
});
test('mouse pointer motion produces browser-clamped scroll coordinates',()=>{
 assert.deepEqual(moveCanvasPan(start(),7,90,40),{left:330,top:240});
});
test('a second pointer cannot move the active drag',()=>{
 assert.equal(moveCanvasPan(start(),8,20,20),null);
});
test('a second pointer ending cannot cancel the active drag',()=>{
 const active=start();assert.equal(finishCanvasPan(active,8),active);
});
test('the original pointer ending releases the drag',()=>{
 assert.equal(finishCanvasPan(start(),7),null);
});
test('null and completed drags ignore pointer movement',()=>{
 assert.equal(moveCanvasPan(null,7,10,10),null);
 assert.equal(finishCanvasPan(null,7),null);
});
test('invalid start coordinates or identifiers do not begin a drag',()=>{
 assert.equal(beginCanvasPan(NaN,1,2,3,4),null);
 assert.equal(beginCanvasPan(1,Infinity,2,3,4),null);
 assert.equal(beginCanvasPan(1,1,2,Infinity,4),null);
 assert.equal(beginCanvasPan(1.5,1,2,3,4),null);
});
test('non-finite moves cannot write invalid scroll values',()=>{
 assert.equal(moveCanvasPan(start(),7,Infinity,1),null);
 assert.equal(moveCanvasPan(start(),7,1,NaN),null);
});
test('pan math does not mutate the captured gesture',()=>{
 const captured=Object.freeze(start());
 assert.deepEqual(moveCanvasPan(captured,7,110,100),{left:310,top:180});
 assert.deepEqual(captured,start());
});
test('hybrid devices preserve the mouse capture when touch ends',()=>{
 let active=start();
 active=finishCanvasPan(active,11);
 assert.deepEqual(moveCanvasPan(active,7,120,85),{left:300,top:195});
 active=finishCanvasPan(active,7);
 assert.equal(moveCanvasPan(active,7,120,85),null);
});
