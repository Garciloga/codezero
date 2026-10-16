import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const src=readFileSync(new URL('../app/api/stripe/webhook/route.ts',import.meta.url),'utf8');
test('cycle 13: Stripe webhook confirms signature and livemode before atomic claim',()=>{
 for(const bit of ['constructEvent(body, signature, webhookSecret)','event.livemode','stripeRuntimeMode(process.env)','stripe_claim_webhook_event','stripe_finish_webhook_event'])
 assert.ok(src.includes(bit),bit);
 assert.ok(src.indexOf('constructEvent(body, signature, webhookSecret)')<src.indexOf('stripe_claim_webhook_event'));
});
test('cycle 13: busy webhook is retryable; processed duplicates are acknowledged',()=>{
 assert.match(src,/claim==="busy"\)return new Response\("Webhook in progress",\{status:503/);
 assert.match(src,/claim==="processed"\)return Response\.json\(\{received:true,duplicate:true\}\)/);
 assert.match(src,/p_claim:lease,p_success:true/);
 assert.match(src,/p_claim:lease,p_success:false/);
 assert.ok(!src.includes('.from("stripe_webhook_events")'));
});
