import test from 'node:test';import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {readBoundedStripeWebhookBody} from '../lib/stripe-webhook-body.ts';
const req=(body,extra={})=>new Request('https://example.test/api/stripe/webhook',{
 method:'POST',body,headers:{'content-type':'application/json',...extra}
});
test('cycle 20: Stripe signed body preserves exact UTF-8 bytes, not reparsed JSON',async()=>{
 const raw='{"data":"á","count": 2}';
 assert.equal(await readBoundedStripeWebhookBody(req(raw),128),raw);
 assert.equal(await readBoundedStripeWebhookBody(req(raw),5),null);
});
test('cycle 20: length spoofing, wrong MIME type and invalid UTF-8 fail closed',async()=>{
 assert.equal(await readBoundedStripeWebhookBody(req('123',{'content-length':'999999'}),64),null);
 assert.equal(await readBoundedStripeWebhookBody(req('{"x":1}',{'content-type':'text/plain'})),null);
 const bad=new Request('https://example.test/api/stripe/webhook',{
  method:'POST',body:new Uint8Array([0xff]),headers:{'content-type':'application/json'}
 });
 assert.equal(await readBoundedStripeWebhookBody(bad),null);
});
test('cycle 20: webhook route has bounded body before signature verification',()=>{
 const src=readFileSync(new URL('../app/api/stripe/webhook/route.ts',import.meta.url),'utf8');
 assert.match(src,/readBoundedStripeWebhookBody\(req\)/);
 assert.ok(src.indexOf('readBoundedStripeWebhookBody(req)')<src.indexOf('constructEvent(body, signature, webhookSecret)'));
 assert.ok(!src.includes('await req.text()'));
});
