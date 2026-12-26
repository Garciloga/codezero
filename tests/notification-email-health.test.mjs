import test from 'node:test';
import assert from 'node:assert/strict';
import {diagnoseNotificationEmailJob,summarizeNotificationEmailHealth} from '../lib/notification-email-health.mjs';
const now=Date.parse('2026-10-16T18:00:00.000Z');
const at=offset=>new Date(now+offset).toISOString();
const job=(status,changes={})=>({status,attempts:0,scheduled_for:at(-60000),next_attempt_at:at(-60000),locked_at:at(-60000),...changes});
test('distinguishes scheduled, eligible, late and retrying jobs',()=>{
 assert.equal(diagnoseNotificationEmailJob(job('pending',{scheduled_for:at(60000),next_attempt_at:at(60000)}),now),'scheduled');
 assert.equal(diagnoseNotificationEmailJob(job('pending'),now),'ready');
 assert.equal(diagnoseNotificationEmailJob(job('pending',{scheduled_for:at(-1200000),next_attempt_at:at(-1200000)}),now),'overdue');
 assert.equal(diagnoseNotificationEmailJob(job('pending',{attempts:2,next_attempt_at:at(60000)}),now),'waiting-retry');
});
test('marks a stale lease at exactly 15 minutes without mutating the job',()=>{
 const record=Object.freeze(job('sending',{attempts:3,locked_at:at(-900000)}));
 assert.equal(diagnoseNotificationEmailJob(record,now),'lease-expired');
 assert.equal(diagnoseNotificationEmailJob({...record,locked_at:at(-899999)},now),'processing');
 assert.equal(record.attempts,3);
});
test('provider acceptance is explicitly not delivery; terminal statuses preserved',()=>{
 assert.equal(diagnoseNotificationEmailJob(job('accepted',{attempts:1}),now),'awaiting-receipt');
 for(const status of ['delivered','bounced','complained','simulated','suppressed','dead','cancelled'])
  assert.equal(diagnoseNotificationEmailJob(job(status,{attempts:1}),now),status);
});
test('incomplete and corrupted rows are reported as unknown, never automatically recovered',()=>{
 for(const val of [null,{},job('sending',{locked_at:null}),job('pending',{next_attempt_at:'nonsense'}),job('sending',{attempts:999}),job('unexpected')])
  assert.equal(diagnoseNotificationEmailJob(val,now),'unknown');
 assert.equal(diagnoseNotificationEmailJob(job('pending'),NaN),'unknown');
});
test('summary counts only operational alerts from the selected rows',()=>{
 const rows=[job('pending',{scheduled_for:at(-1200000),next_attempt_at:at(-1200000)}),job('sending',{attempts:1,locked_at:at(-1200000)}),job('accepted',{attempts:1}),job('pending',{next_attempt_at:null})];
 assert.deepEqual(summarizeNotificationEmailHealth(rows,now),{overdue:1,leaseExpired:1,unknown:1});
 assert.deepEqual(summarizeNotificationEmailHealth(null,now),{overdue:0,leaseExpired:0,unknown:0});
});
