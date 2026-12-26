import test from 'node:test';
import assert from 'node:assert/strict';
import {notificationQuotaDisposition} from '../lib/notification-email-quota-policy.mjs';

test('only a positive quota reservation permits external sending',()=>{
 assert.deepEqual(notificationQuotaDisposition('reserved'),{action:'send'});
 for(const value of ['stale_claim','quota_exhausted','ineligible',false,true,null,undefined,'unknown',{}])
  assert.notEqual(notificationQuotaDisposition(value).action,'send');
});
test('stale claim is skipped, never suppressed or retried by a former worker',()=>{
 assert.deepEqual(notificationQuotaDisposition('stale_claim'),{action:'skip'});
});
test('exhaustion and revoked eligibility have distinct non-sensitive suppression reasons',()=>{
 assert.deepEqual(notificationQuotaDisposition('quota_exhausted'),{action:'suppress',errorCode:'DAILY_LIMIT'});
 assert.deepEqual(notificationQuotaDisposition('ineligible'),{action:'suppress',errorCode:'ELIGIBILITY_CHANGED'});
});
test('unknown or malformed DB responses fail closed through the retry/error path',()=>{
 for(const value of [false,true,null,undefined,'reserved ','unknown',42,{}])
  assert.deepEqual(notificationQuotaDisposition(value),{action:'retry'});
});
