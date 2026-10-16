import test from 'node:test';
import assert from 'node:assert/strict';
import {notificationHttpFailureCode,notificationFailureDisposition} from '../lib/notification-email-failures.mjs';
test('temporary network responses and permanent HTTP failures have distinct classifications',()=>{
 for(const n of [408,425,429,500,502,503,599])assert.equal(notificationHttpFailureCode(n),'PROVIDER_TEMPORARY');
 for(const n of [400,401,403,404,409,422])assert.equal(notificationHttpFailureCode(n),'PROVIDER_PERMANENT');
 assert.equal(notificationHttpFailureCode(null),'PROVIDER_UNCERTAIN');
 assert.equal(notificationHttpFailureCode(999),'PROVIDER_UNCERTAIN');
});
test('invalid payloads and permanent failures never retry',()=>{
 for(const code of ['PROVIDER_PERMANENT','RECIPIENT_DENIED','INVALID_JOB','INVALID_TEMPLATE','INVALID_ORIGIN'])
  assert.equal(notificationFailureDisposition(code,1),'dead');
});
test('temporary failures respect bounded retry attempts',()=>{
 for(const code of ['PROVIDER_TEMPORARY','LOOKUP_UNAVAILABLE','QUOTA_UNAVAILABLE','PROVIDER_UNCERTAIN']){
  assert.equal(notificationFailureDisposition(code,1),'pending');
  assert.equal(notificationFailureDisposition(code,4),'pending');
  assert.equal(notificationFailureDisposition(code,5),'dead');
 }
 for(const attempt of [0,-1,6,NaN])assert.equal(notificationFailureDisposition('LOOKUP_UNAVAILABLE',attempt),'dead');
});
