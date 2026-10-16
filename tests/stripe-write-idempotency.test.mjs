import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const checkout=readFileSync(new URL('../app/api/stripe/checkout/route.ts',import.meta.url),'utf8');
const webhook=readFileSync(new URL('../app/api/stripe/webhook/route.ts',import.meta.url),'utf8');
test('cycle 14: repeated checkout uses stable Stripe idempotency key and metadata within window',()=>{
 assert.match(checkout,/checkoutBucket=Math\.floor\(Date\.now\(\)\/300000\)/);
 assert.match(checkout,/authorizationTime=new Date\(checkoutBucket\*300000\)\.toISOString\(\)/);
 assert.match(checkout,/idempotencyKey:`cz-base-\$\{user\.id\}-\$\{plan\}-\$\{interval\}-\$\{checkoutBucket\}`/);
 assert.ok(!checkout.includes('randomInt'));
});
test('cycle 14: AI schedule create and update use verified signed event idempotency',()=>{
 assert.match(webhook,/idempotencyKey:`cz-ai-schedule-\$\{event\.id\}`/);
 assert.match(webhook,/idempotencyKey:`cz-ai-schedule-update-\$\{event\.id\}`/);
});
