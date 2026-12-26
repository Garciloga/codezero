import test from 'node:test';
import assert from 'node:assert/strict';
import {leadershipOutline} from '../lib/orbit-leadership-outline.ts';
const person=(id,parent=null)=>({user_id:id,display_name:id,reports_to:parent,percent:50,total:2,completed:1});
const flatten=nodes=>nodes.flatMap(n=>[n,...flatten(n.children)]);
test('outline reuses only authorized rows and never invents an invisible ancestor',()=>{
 const people=[person('viewer'),person('a','viewer'),person('b','a'),person('delegated','outside')];
 const roots=leadershipOutline(people,'viewer');assert.deepEqual(roots.map(n=>n.id),['a','delegated']);assert.equal(roots[0].children[0].id,'b');
 assert.deepEqual(new Set(flatten(roots).map(n=>n.id)),new Set(['a','b','delegated']));assert.ok(!JSON.stringify(roots).includes('outside'));
});
test('cycles and disconnected components remain bounded, complete and marked',()=>{
 const roots=leadershipOutline([person('a','b'),person('b','a'),person('c','missing')],'viewer');
 assert.equal(flatten(roots).length,3);assert.ok(roots.some(n=>n.detached));
});
test('depth limit preserves discoverability and does not silently drop authorized people',()=>{
 const rows=Array.from({length:50},(_,i)=>person('p'+i,i?'p'+(i-1):'viewer'));
 const roots=leadershipOutline(rows,'viewer',3),all=flatten(roots);assert.equal(all.length,50);assert.equal(new Set(all.map(n=>n.id)).size,50);assert.ok(all.some(n=>n.limited));assert.ok(roots.some(n=>n.detached));
});
test('projection drops private extras and unknown progress never becomes zero',()=>{
 const roots=leadershipOutline([{...person('x'),percent:NaN,privateReason:'PRIVATE_REASON'}, {...person('y'),percent:0}],'viewer');
 assert.equal(roots[0].percent,null);assert.equal(roots[1].percent,0);assert.ok(!JSON.stringify(roots).includes('PRIVATE_REASON'));
});
