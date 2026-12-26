import test from 'node:test';
import assert from 'node:assert/strict';
import {captureCanvasPan, moveCanvasPan, finishCanvasPan} from './canvas-pan.ts';
const coords=[7,120,80,300,200];
test('capture succeeds before the drag becomes active',()=>{
 const calls=[];const pan=captureCanvasPan(...coords,id=>calls.push(id));
 assert.deepEqual(calls,[7]);
 assert.deepEqual(pan,{pointerId:7,x:120,y:80,left:300,top:200});
});
test('rejected browser capture does not leave active gesture state',()=>{
 const pan=captureCanvasPan(...coords,()=>{throw new Error('NotFoundError');});
 assert.equal(pan,null);assert.equal(moveCanvasPan(pan,7,2,2),null);
});
test('legacy WebView unsupported capture behaves as no drag',()=>{
 const pan=captureCanvasPan(...coords,()=>{throw new TypeError('capture unavailable');});
 assert.equal(pan,null);
});
test('capture is never attempted for invalid pointer identity',()=>{
 let count=0;const pan=captureCanvasPan(NaN,1,2,3,4,()=>count++);
 assert.equal(pan,null);assert.equal(count,0);
});
test('capture is never attempted for invalid scroll geometry',()=>{
 let count=0;const pan=captureCanvasPan(7,1,2,Infinity,4,()=>count++);
 assert.equal(pan,null);assert.equal(count,0);
});
test('owned pointer continues to pan and releases normally',()=>{
 const p=captureCanvasPan(...coords,()=>{});
 assert.deepEqual(moveCanvasPan(p,7,105,70),{left:315,top:210});
 assert.equal(finishCanvasPan(p,7),null);
});
test('another pointer cannot move a captured drag',()=>{
 const p=captureCanvasPan(...coords,()=>{});
 assert.equal(moveCanvasPan(p,42,105,70),null);
 assert.equal(finishCanvasPan(p,42),p);
});
test('capturing does not mutate input coords',()=>{
 const source=Object.freeze([...coords]);
 const p=captureCanvasPan(...source,()=>{});
 assert.deepEqual(p,{pointerId:7,x:120,y:80,left:300,top:200});
 assert.deepEqual(source,coords);
});
