import test from 'node:test';
import assert from 'node:assert/strict';
import {clampTreeZoom,fitTreeZoom,zoomAroundPointer,TREE_ZOOM_MIN,TREE_ZOOM_MAX} from './tree-zoom.ts';

const base={oldZoom:1,newZoom:1.5,worldWidth:1000,worldHeight:600,
 viewportWidth:400,viewportHeight:200,scrollLeft:200,scrollTop:100,anchorX:200,anchorY:100};

test('zoom preserves world coordinates under a centered pointer',()=>{
 assert.deepEqual(zoomAroundPointer(base),{left:400,top:200});
});
test('zoom anchored at a noncentral cursor does not jump to selected node',()=>{
 assert.deepEqual(zoomAroundPointer({...base,anchorX:50,anchorY:20}),{left:325,top:160});
});
test('zoom out clamps to top-left extents without a negative scroll',()=>{
 assert.deepEqual(zoomAroundPointer({...base,newZoom:.25,scrollLeft:0,scrollTop:0,anchorX:0,anchorY:0}),{left:0,top:0});
});
test('zoom in at bottom-right clamps to new extents',()=>{
 assert.deepEqual(zoomAroundPointer({...base,scrollLeft:600,scrollTop:400,anchorX:400,anchorY:200}),{left:1100,top:700});
});
test('no scroll is possible when scaled content is smaller than viewport',()=>{
 assert.deepEqual(zoomAroundPointer({...base,worldWidth:50,worldHeight:20}),{left:0,top:0});
});
test('invalid geometry and scroll input yield finite, nonnegative coordinates',()=>{
 const result=zoomAroundPointer({...base,worldWidth:NaN,worldHeight:-8,scrollLeft:Infinity,
  scrollTop:NaN,anchorX:Infinity,anchorY:NaN,newZoom:Infinity});
 assert.deepEqual(result,{left:0,top:0});
});
test('zoom bounds handle nonfinite values and out-of-range requests',()=>{
 assert.equal(clampTreeZoom(NaN),1);
 assert.equal(clampTreeZoom(Infinity),1);
 assert.equal(clampTreeZoom(-12),TREE_ZOOM_MIN);
 assert.equal(clampTreeZoom(99),TREE_ZOOM_MAX);
 assert.equal(clampTreeZoom(.8),.8);
});
test('fit zoom respects both axes, borders and zoom bounds',()=>{
 assert.equal(fitTreeZoom(1024,724,1000,600),1);
 assert.equal(fitTreeZoom(524,324,1000,600),.5);
 assert.equal(fitTreeZoom(10000,10000,100,100),TREE_ZOOM_MAX);
 assert.equal(fitTreeZoom(50,50,10000,10000),TREE_ZOOM_MIN);
});
test('fit rejects unavailable or invalid dimensions',()=>{
 assert.equal(fitTreeZoom(0,800,100,100),1);
 assert.equal(fitTreeZoom(Infinity,800,100,100),1);
 assert.equal(fitTreeZoom(500,800,0,100),1);
});
test('round-trip zoom approximately restores an interior viewport position',()=>{
 const forward=zoomAroundPointer({...base,scrollLeft:300,scrollTop:160,newZoom:1.4});
 const back=zoomAroundPointer({...base,oldZoom:1.4,newZoom:1,scrollLeft:forward.left,scrollTop:forward.top});
 assert.ok(Math.abs(back.left-300)<1e-8);
 assert.ok(Math.abs(back.top-160)<1e-8);
});
