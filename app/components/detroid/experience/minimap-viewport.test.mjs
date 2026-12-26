import test from 'node:test';
import assert from 'node:assert/strict';
import {minimapFraction,minimapTarget,minimapKeyboardTarget} from './minimap-viewport.ts';
const view={worldWidth:1000,worldHeight:600,zoom:1,viewportWidth:400,viewportHeight:200};
test('minimap pointer maps display coordinates into bounded world fractions',()=>{
 assert.deepEqual(minimapFraction(150,70,{left:50,top:20,width:200,height:100}),{x:.5,y:.5});
 assert.deepEqual(minimapFraction(-20,400,{left:50,top:20,width:200,height:100}),{x:0,y:1});
});
test('minimap rejects detached, zero-sized and nonfinite rectangles',()=>{
 assert.equal(minimapFraction(20,20,{left:0,top:0,width:0,height:90}),null);
 assert.equal(minimapFraction(Infinity,20,{left:0,top:0,width:200,height:90}),null);
 assert.equal(minimapFraction(20,20,{left:NaN,top:0,width:200,height:90}),null);
});
test('center pan matches viewport scroll coordinates',()=>{
 assert.deepEqual(minimapTarget(.5,.5,view),{left:300,top:200});
 assert.deepEqual(minimapTarget(0,0,view),{left:0,top:0});
 assert.deepEqual(minimapTarget(1,1,view),{left:600,top:400});
});
test('zoom is applied once and new scroll bounds remain finite',()=>{
 assert.deepEqual(minimapTarget(1,1,{...view,zoom:.5}),{left:100,top:100});
 assert.deepEqual(minimapTarget(.5,.5,{...view,zoom:2}),{left:800,top:500});
});
test('small map has no scrollable area',()=>{
 assert.deepEqual(minimapTarget(.8,.8,{...view,worldWidth:30,worldHeight:40}),{left:0,top:0});
});
test('out of range and untrusted numbers cannot emit negative or nonfinite scroll',()=>{
 assert.deepEqual(minimapTarget(-100,1000,view),{left:0,top:400});
 assert.deepEqual(minimapTarget(NaN,Infinity,view),{left:0,top:0});
 assert.deepEqual(minimapTarget(.5,.5,{...view,zoom:Infinity,worldWidth:NaN,worldHeight:-1}),{left:0,top:0});
});
test('arrow navigation pans by viewport-based increments and clamps',()=>{
 assert.deepEqual(minimapKeyboardTarget({left:0,top:0},'ArrowRight',view),{left:260,top:0});
 assert.deepEqual(minimapKeyboardTarget({left:0,top:0},'ArrowDown',view),{left:0,top:130});
 assert.deepEqual(minimapKeyboardTarget({left:580,top:390},'ArrowRight',view),{left:600,top:390});
 assert.deepEqual(minimapKeyboardTarget({left:0,top:10},'ArrowUp',view),{left:0,top:0});
});
test('Home and End navigate the scroll extent without changing selection',()=>{
 assert.deepEqual(minimapKeyboardTarget({left:300,top:200},'Home',view),{left:0,top:0});
 assert.deepEqual(minimapKeyboardTarget({left:300,top:200},'End',view),{left:600,top:400});
 assert.equal(minimapKeyboardTarget({left:300,top:200},'Escape',view),null);
});
test('untrusted scroll offsets are clamped safely',()=>{
 assert.deepEqual(minimapKeyboardTarget({left:Infinity,top:NaN},'ArrowLeft',view),{left:0,top:0});
 assert.deepEqual(minimapKeyboardTarget({left:-4,top:999999},'ArrowDown',view),{left:0,top:400});
});
