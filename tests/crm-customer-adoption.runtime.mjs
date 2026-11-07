import test from 'node:test';
import assert from 'node:assert/strict';
import {evaluateCustomerAdoption,customerAdoptionAlerts} from '../lib/crm-customer-adoption.ts';
const anchor=Date.parse('2026-11-07T18:00:00.000Z');
const older='2026-09-01T12:00:00.000Z';
const make=(overrides={})=>({
 account_id:'00000000-0000-4000-8000-000000000001',
 organization_id:'00000000-0000-4000-8000-000000000002',
 closed_at:older,organization_created_at:older,enabled_members:10,
 active_7d:8,active_30d:9,active_previous_7d:8,active_previous_30d:6,
 clock_actions_30d:24,training_actions_30d:6,academy_actions_30d:2,time_off_actions_30d:0,course_decision_actions_30d:0,attendance_ack_actions_30d:0,
 last_observed_at:'2026-11-06T18:00:00.000Z',as_of:new Date(anchor).toISOString(),
 ...overrides,
});
test('green requires actual adoption activity rather than seat assignment',()=>{
 const v=evaluateCustomerAdoption(make(),anchor);
 assert.equal(v.status,'green');assert.equal(v.score,87);assert.equal(v.ratio30,90);
 assert.equal(customerAdoptionAlerts(make(),anchor).length,0);
});
test('new customer remains unscored until 14 days',()=>{
 const v=evaluateCustomerAdoption(make({closed_at:'2026-11-05T10:00:00.000Z'}),anchor);
 assert.equal(v.status,'unknown');assert.equal(v.score,null);
});
test('gray when no usage evidence at all, without automatic churn accusations',()=>{
 const s=make({active_7d:0,active_30d:0,active_previous_7d:0,active_previous_30d:0,
  clock_actions_30d:0,training_actions_30d:0,academy_actions_30d:0,last_observed_at:null});
 assert.equal(evaluateCustomerAdoption(s,anchor).status,'unknown');
 assert.deepEqual(customerAdoptionAlerts(s,anchor),[]);
});
test('yellow and red for observed low adoption, with monthly idempotent keys',()=>{
 const yellow=make({active_7d:4,active_30d:5,active_previous_7d:4});
 assert.equal(evaluateCustomerAdoption(yellow,anchor).status,'yellow');
 const warning=customerAdoptionAlerts(yellow,anchor);
 assert.equal(warning.length,1);assert.equal(warning[0].severity,'warning');
 const red=make({active_7d:0,active_30d:0,active_previous_7d:0,active_previous_30d:3,
  clock_actions_30d:0,training_actions_30d:0,academy_actions_30d:0});
 assert.equal(evaluateCustomerAdoption(red,anchor).status,'red');
 const alerts=customerAdoptionAlerts(red,anchor);
 assert.equal(alerts[0].severity,'critical');assert.equal(alerts[0].crm_account_id,red.account_id);
 assert.equal(alerts[0].dedupe_key,'customer_low_adoption:'+red.account_id+':2026-11');
});
test('week-on-week decline has a separate deduplicated warning',()=>{
 const s=make({active_7d:2,active_30d:5,active_previous_7d:7});
 const alerts=customerAdoptionAlerts(s,anchor);
 assert.equal(alerts.length,2);
 assert.equal(alerts[1].kind,'customer_activity_drop');
 assert.equal(alerts[1].detail.active_previous_7d,7);
});
test('invalid or empty member metrics remain unscored',()=>{
 assert.equal(evaluateCustomerAdoption(make({enabled_members:0}),anchor).status,'unknown');
 assert.equal(evaluateCustomerAdoption(make({active_30d:11}),anchor).status,'unknown');
 assert.equal(evaluateCustomerAdoption(null,anchor).status,'unknown');
});

test('Time Off events are validated as product activity without claiming comprehensive health',()=>{
 const withLeave=make({time_off_actions_30d:4});
 assert.equal(evaluateCustomerAdoption(withLeave,anchor).status,'green');
 assert.equal(evaluateCustomerAdoption(make({time_off_actions_30d:-1}),anchor).status,'unknown');
 assert.equal(evaluateCustomerAdoption(make({time_off_actions_30d:Number.NaN}),anchor).status,'unknown');
});

test('submitted course decisions and digital attendance acknowledgments are validated as distinct activity sources',()=>{
 const s=make({course_decision_actions_30d:4,attendance_ack_actions_30d:2});
 assert.equal(evaluateCustomerAdoption(s,anchor).status,'green');
 assert.equal(evaluateCustomerAdoption(make({course_decision_actions_30d:-1}),anchor).status,'unknown');
 assert.equal(evaluateCustomerAdoption(make({attendance_ack_actions_30d:NaN}),anchor).status,'unknown');
});
