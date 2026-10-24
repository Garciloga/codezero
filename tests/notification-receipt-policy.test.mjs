import test from 'node:test';
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {parseNotificationReceipt,canAdvanceNotificationReceipt,verifyNotificationReceiptSignature} from '../lib/notification-receipt-policy.mjs';
const secret='A'.repeat(40),now=1792166400,body='{"eventId":"qa-event-123","providerId":"provider-123","status":"delivered"}',timestamp=String(now);
const sign=(raw,t)=>createHmac('sha256',secret).update(t+'.'+raw).digest('hex');
test('receipt must include only bounded opaque IDs and known states',()=>{
 assert.deepEqual(parseNotificationReceipt(JSON.parse(body)),{eventId:'qa-event-123',providerId:'provider-123',status:'delivered'});
 for(const bad of [
  {eventId:'short',providerId:'provider-123',status:'delivered'},
  {eventId:'qa-event-123',providerId:'provider-123',status:'sent'},
  {eventId:'qa-event-123',providerId:'<script>x</script>',status:'bounced'},
  {eventId:'qa-event-123',providerId:'provider-123',status:{x:1}}
 ])assert.equal(parseNotificationReceipt(bad),null);
});
test('HMAC is bound to exact payload, timestamp and secret',()=>{
 const signature=sign(body,timestamp);
 assert.equal(verifyNotificationReceiptSignature({rawBody:body,timestamp,signature,secret,now}),true);
 assert.equal(verifyNotificationReceiptSignature({rawBody:body+' ',timestamp,signature,secret,now}),false);
 assert.equal(verifyNotificationReceiptSignature({rawBody:body,timestamp,signature,secret:'weak',now}),false);
 assert.equal(verifyNotificationReceiptSignature({rawBody:body,timestamp,signature:'invalid',secret,now}),false);
 assert.equal(verifyNotificationReceiptSignature({rawBody:body,timestamp,signature,secret,now:now+301}),false);
});
test('out-of-order receipt cannot reverse bounced or complaint state',()=>{
 assert.equal(canAdvanceNotificationReceipt('accepted','delivered'),true);
 assert.equal(canAdvanceNotificationReceipt('accepted','bounced'),true);
 assert.equal(canAdvanceNotificationReceipt('delivered','bounced'),true);
 assert.equal(canAdvanceNotificationReceipt('bounced','delivered'),false);
 assert.equal(canAdvanceNotificationReceipt('complained','delivered'),false);
 assert.equal(canAdvanceNotificationReceipt('delivered','delivered'),false);
});
