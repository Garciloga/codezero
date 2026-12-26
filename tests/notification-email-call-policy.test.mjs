import test from 'node:test';
import assert from 'node:assert/strict';
import {notificationProviderBeginDisposition} from '../lib/notification-email-call-policy.mjs';

test('only a successfully persisted begin marker authorizes a real provider call',()=>{
 assert.equal(notificationProviderBeginDisposition('started'),'send');
 for(const value of ['ineligible','stale_claim',true,false,null,undefined,'',{}])
  assert.notEqual(notificationProviderBeginDisposition(value),'send');
});
test('revoked eligibility suppresses while reclaimed leases are skipped',()=>{
 assert.equal(notificationProviderBeginDisposition('ineligible'),'suppress');
 assert.equal(notificationProviderBeginDisposition('stale_claim'),'skip');
});
test('unknown or malformed begin results fail closed',()=>{
 for(const value of ['started ',true,false,0,null,{},undefined,'unknown'])
  assert.equal(notificationProviderBeginDisposition(value),'uncertain');
});
