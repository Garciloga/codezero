import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const src=readFileSync(new URL('../app/api/stripe/webhook/route.ts',import.meta.url),'utf8');
test('cycle 18: subscription events scope by current subscription and customer even when metadata has user id',()=>{
 assert.match(src,/\.eq\("id", metadataUserId\)\.eq\("stripe_customer_id", customerId\)/);
 assert.match(src,/\.eq\("stripe_subscription_id", subscription\.id\)/);
 assert.match(src,/\.eq\('stripe_subscription_id',subscription\.id\)\.eq\('stripe_customer_id',customerId\)/);
});
test('cycle 18: addon updates do not fall back to unverified user metadata when bound owner is absent',()=>{
 assert.match(src,/const addonOwner=owner\?\.id\?\?null/);
 assert.ok(!src.includes('const addonOwner=owner?.id??metadataUserId'));
});
