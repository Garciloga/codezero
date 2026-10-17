import test from 'node:test';
import assert from 'node:assert/strict';
import {notificationHttpFailureCode,notificationFailureDisposition} from '../lib/notification-email-failures.mjs';
test('only explicit rate-limit rejection is retryable after a provider HTTP call',()=>{
 assert.equal(notificationHttpFailureCode(429),'PROVIDER_TEMPORARY');
 for(const n of [408,425,500,502,503,599])assert.equal(notificationHttpFailureCode(n),'PROVIDER_UNCERTAIN');
 for(const n of [400,401,403,404,409,422])assert.equal(notificationHttpFailureCode(n),'PROVIDER_PERMANENT');
 assert.equal(notificationHttpFailureCode(null),'PROVIDER_UNCERTAIN');
 assert.equal(notificationHttpFailureCode(999),'PROVIDER_UNCERTAIN');
});
test('invalid payloads and permanent or uncertain failures never retry',()=>{
 for(const code of ['PROVIDER_PERMANENT','PROVIDER_UNCERTAIN','RECIPIENT_DENIED','INVALID_JOB','INVALID_TEMPLATE','INVALID_ORIGIN'])
  assert.equal(notificationFailureDisposition(code,1),'dead');
});
test('known temporary failures respect bounded retry attempts',()=>{
 for(const code of ['PROVIDER_TEMPORARY','LOOKUP_UNAVAILABLE','QUOTA_UNAVAILABLE']){
  assert.equal(notificationFailureDisposition(code,1),'pending');
  assert.equal(notificationFailureDisposition(code,4),'pending');
  assert.equal(notificationFailureDisposition(code,5),'dead');
 }
 for(const attempt of [0,-1,6,NaN])assert.equal(notificationFailureDisposition('LOOKUP_UNAVAILABLE',attempt),'dead');
});
test('5xx and timeout-like outcomes are quarantined for reconciliation',()=>{
 for(const status of [408,425,500,502,503,504]){
  const code=notificationHttpFailureCode(status);
  assert.equal(code,'PROVIDER_UNCERTAIN');
  assert.equal(notificationFailureDisposition(code,1),'dead');
 }
});
