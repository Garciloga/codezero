import test from 'node:test';
import assert from 'node:assert/strict';
import {planSupportAlerts,supportAlertRetry} from '../lib/support-alert-dispatch.mjs';
const key=(id,kind,ms)=>`support-ticket:${id}:${kind}:${ms}`;
const when='2026-10-16T11:00:00.000Z';
const ms=Date.parse(when);
const candidate=(id=1, kind='response_overdue', overrides={})=>({
  ticketId:id,kind,dueAt:when,priority:'urgent',assigned:true,
  dedupeKey:key(id,kind,ms), ...overrides,
});

test('creates transport-neutral event without identifying people',()=>{
 const [event]=planSupportAlerts([candidate()]);
 assert.deepEqual(event,{
  eventType:'support.sla.response_overdue',subjectType:'support_ticket',subjectId:1,
  dueAt:when,priority:'urgent',recipientScope:'platform_support_staff',dedupeKey:key(1,'response_overdue',ms),
 });
 assert.ok(!JSON.stringify(event).includes('email'));
 assert.ok(Object.isFrozen(event));
});
test('repeated candidates collapse locally, persisted receipts suppress polling repeats',()=>{
 const a=candidate(1),b=candidate(2);
 assert.deepEqual(planSupportAlerts([a,a,b,b]).map(x=>x.subjectId),[1,2]);
 assert.deepEqual(planSupportAlerts([a,b],{persistedKeys:[a.dedupeKey]}).map(x=>x.subjectId),[2]);
});
test('a repeated key with another ticket or event type never silently aliases',()=>{
 assert.throws(()=>planSupportAlerts([candidate(2,'response_overdue',{dedupeKey:key(1,'response_overdue',ms)})]),/INVALID_ALERT_IDENTITY/);
 assert.throws(()=>planSupportAlerts([candidate(1,'resolution_overdue',{dedupeKey:key(1,'response_overdue',ms)})]),/INVALID_ALERT_IDENTITY/);
});
test('all candidates are validated before any batch can be released',()=>{
 assert.throws(()=>planSupportAlerts([candidate(),candidate(2,'invalid')],{limit:1}),/INVALID_ALERT_CANDIDATE/);
 assert.throws(()=>planSupportAlerts([candidate(),candidate(2,'response_overdue',{dueAt:'yesterday'})]),/INVALID_ALERT_IDENTITY/);
});
test('invalid identity fields and potentially forged deadlines fail closed',()=>{
 const bad=[{ticketId:-1},{ticketId:2.4},{assigned:'yes'},{priority:'root'},
  {dueAt:'2026-02-30T11:00:00.000Z'},{dueAt:'2026-10-16T11:00:00Z'},
  {dueAt:'1970-01-01T00:00:00.000Z'},{dedupeKey:'../../etc/passwd'}];
 for(const fields of bad) assert.throws(()=>planSupportAlerts([candidate(1,'response_overdue',fields)]),TypeError);
});
test('planner bounds output and rejects invalid inputs and limits',()=>{
 assert.equal(planSupportAlerts(Array.from({length:150},(_,i)=>candidate(i+1))).length,100);
 assert.equal(planSupportAlerts(Array.from({length:150},(_,i)=>candidate(i+1)),{limit:4}).length,4);
 for(const limit of [0,101,1.5,Infinity]) assert.throws(()=>planSupportAlerts([candidate()],{limit}),/INVALID_ALERT_BATCH/);
 for(const malformed of [null,{},'x']) assert.throws(()=>planSupportAlerts(malformed),/INVALID_ALERT_BATCH/);
 assert.throws(()=>planSupportAlerts([candidate()],{persistedKeys:['x'.repeat(181)]}),/INVALID_KNOWN_KEY/);
});
test('retry schedule uses bounded exponential backoff then dead letters',()=>{
 const at='2026-10-16T12:00:00.000Z';
 assert.deepEqual([1,2,3,4,5].map(x=>supportAlertRetry(x,at).retryAt),[
  '2026-10-16T12:01:00.000Z','2026-10-16T12:02:00.000Z',
  '2026-10-16T12:04:00.000Z','2026-10-16T12:08:00.000Z',null,
 ]);
 assert.equal(supportAlertRetry(5,at).terminal,true);
 for(const a of [0,6,-1,1.5,'1']) assert.throws(()=>supportAlertRetry(a,at),/INVALID_RETRY_ATTEMPT/);
 assert.throws(()=>supportAlertRetry(1,'invalid'),/INVALID_RETRY_TIME/);
});
test('event objects and plans do not mutate source candidates',()=>{
 const a=candidate();const copy=structuredClone(a);const result=planSupportAlerts([a]);
 assert.deepEqual(a,copy);
 assert.ok(Object.isFrozen(result));
 assert.throws(()=>{result.push(a)},TypeError);
});
