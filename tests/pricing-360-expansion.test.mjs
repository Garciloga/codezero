import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {estimateExpansion} from '../lib/commercial/pricing-360-expansion.mjs';
const read=p=>JSON.parse(readFileSync(new URL('../lib/commercial/'+p,import.meta.url),'utf8'));
const base=read('pricing-360-v2.json'),policy=read('pricing-360-expansion-draft.json');
const q=(over={})=>estimateExpansion(base,policy,{country:'MX',plan:'360',interval:'year',seats:50,...over});
test('marginal discounts preserve increasing totals and do not affect monthly or enterprise',()=>{
 assert.equal(q().volumeDiscountCents,7152);
 assert.equal(q({seats:49}).volumeDiscountCents,0);
 for(const n of [50,100,250,500,999])assert.ok(q({seats:n}).knownSubtotalCents>q({seats:n-1}).knownSubtotalCents);
 assert.equal(q({interval:'month'}).volumeDiscountCents,0);
 assert.equal(q({interval:'month'}).baseCents,745000);
 assert.equal(q().baseCents,7152000);
 assert.equal(q({plan:'enterprise'}).volumeDiscountCents,0);
 assert.equal(q({seats:1000}).requiresCustomQuote,true);
});
test('regional fixed prices do not automatically convert unsupported countries or modules',()=>{
 assert.equal(q({country:'US',seats:5}).baseCents,54000);
 assert.equal(q({country:'BR',interval:'month',seats:5}).baseCents,28125);
 assert.equal(q({country:'JP'}).knownSubtotalCents,null);
 assert.equal(q({country:'US',modules:[{key:'inventory_office',quantity:1}]}).lines[0].amountCents,null);
});
test('module units, independent purchase estimate, one-time vs recurring, no double billing',()=>{
 assert.equal(q({modules:[{key:'prisma',quantity:5}]}).lines[0].amountCents,0);
 assert.equal(q({modules:[{key:'inventory_office',quantity:1}]}).recurringCents,358800);
 assert.equal(q({modules:[{key:'inventory_business',quantity:2}]}).recurringCents,1197600);
 assert.equal(q({modules:[{key:'screening',quantity:3}]}).oneTimeCents,59700);
 assert.equal(q({plan:'standalone',seats:5,modules:[{key:'time_tracking',quantity:5}]}).knownSubtotalCents,174000);
});
test('invalid inputs fail and draft never enables payment or entitlements',()=>{
 assert.throws(()=>q({plan:'free',seats:5,modules:[{key:'time_tracking',quantity:5}]}),/FREE_NO_PAID_ADDONS/);
 assert.throws(()=>q({modules:[{key:'prisma',quantity:5},{key:'prisma',quantity:5}]}),/INVALID_OR_DUPLICATE_MODULE/);
 assert.throws(()=>q({modules:[{key:'prisma',quantity:51}]}),/MODULE_QUANTITY_EXCEEDS_SEATS/);
 assert.throws(()=>q({modules:[{key:'inventory_office',quantity:2}]}),/ONE_ORGANIZATION_PER_QUOTE/);
 assert.throws(()=>q({plan:'standalone',modules:[{key:'time_tracking',quantity:4}]}),/MODULE_MINIMUM_QUANTITY/);
 for(const a of [q(),q({plan:'enterprise'}),q({country:'BR'})]){assert.equal(a.canPurchase,false);assert.equal(a.grantsEntitlements,false);assert.equal(a.finalTotalCents,null);assert.equal(a.requiresOwnerApproval,true);}
});
