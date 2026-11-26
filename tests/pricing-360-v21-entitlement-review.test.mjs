import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
import {reviewPlan} from '../lib/commercial/pricing-360-v21-entitlement-review.mjs';
const read=p=>JSON.parse(readFileSync(new URL('../lib/commercial/'+p,import.meta.url),'utf8'));
const c=read('pricing-360-v2.json'),m=read('pricing-360-v21-entitlement-mapping.json');
const q=(over={})=>reviewPlan(c,m,{role:'admin',activeMembership:true,sameOrganization:true,internalOrganization:false,plan:'360',seats:5,...over});
test('all modules mapped, cumulative scope only',()=>{
 assert.equal(m.modules.length,26);for(const [plan,count] of [['free',5],['essential',5],['professional',12],['360',18],['enterprise',19]])assert.equal(q({plan}).proposedModules.length,count);
 assert.ok(q({plan:'enterprise'}).proposedModules.every(x=>x.classification!=='separate_offer'));assert.ok(q({plan:'free'}).proposedModules.every(x=>x.scope==='limited'));
});
test('no cross-tenant or automatic grants',()=>{
 for(const patch of [{role:'outsider'},{activeMembership:false},{sameOrganization:false},{connectionError:true}])assert.equal(q(patch).proposedModules.length,0);
 assert.equal(q().canActivate,false);assert.deepEqual(q().grantedModules,[]);assert.equal(q().requiresIndividualSeatAssignment,true);
 assert.equal(q({internalOrganization:true}).preserveExistingRights,true);assert.equal(q({plan:'core'}).preserveExistingRights,true);assert.throws(()=>q({seats:4}),/INVALID_SEAT_LIMIT/);
});

test('QA membership roles and strict evidence flags',()=>{for(const role of ['learner','supervisor','owner','admin','manager','employee']){assert.equal(q({role}).status,'review_required');assert.equal(q({role}).canActivate,false)}for(const patch of [{activeMembership:'true'},{sameOrganization:1},{internalOrganization:undefined},{internalOrganization:'false'},{connectionError:null},{connectionError:'false'}]){assert.equal(q(patch).status,'membership_unverified');assert.equal(q(patch).proposedModules.length,0)}});
