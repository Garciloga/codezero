import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {customerSuccessPriorities} from '../lib/crm-customer-success-priorities.ts';

const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const qa=read('tests/sql/harkat-customer360-qa-customer-lifecycle.sql');
const baseline=()=>({
 adoption:{status:'unknown'},support:{status:'unknown'},commercial:null,
 pulse:{status:'unavailable',csatAverage:null,npsScore:null},
 onboarding:{established:0,completed:0,partial:false},
});

test('a newly won customer starts with one onboarding suggestion, not fabricated adoption/financial signals',()=>{
 const suggestions=customerSuccessPriorities(baseline());
 assert.deepEqual(suggestions.map(s=>s.key),['onboarding_create']);
 assert.equal(suggestions[0].priority,'info');
});
test('registered onboarding milestones prompt progress instead of duplicate creation',()=>{
 const suggestions=customerSuccessPriorities({
  ...baseline(),onboarding:{established:4,completed:0,partial:false},
 });
 assert.deepEqual(suggestions.map(s=>s.key),['onboarding_progress']);
 const finished=customerSuccessPriorities({
  ...baseline(),onboarding:{established:4,completed:4,partial:false},
 });
 assert.deepEqual(finished,[]);
});
test('missing task-query coverage does not misclassify onboarding as absent',()=>{
 const result=customerSuccessPriorities({...baseline(),onboarding:{established:0,completed:0,partial:true}});
 assert.deepEqual(result,[]);
});
test('urgent support/expired contract take precedence without asserting nonpayment',()=>{
 const suggestions=customerSuccessPriorities({
  ...baseline(),support:{status:'red'},commercial:{contractHealth:'expired',overallocatedSeats:0},
  onboarding:{established:4,completed:1,partial:false},
 });
 assert.equal(suggestions[0].priority,'critical');
 assert.equal(suggestions[1].priority,'critical');
 assert.ok(!suggestions.some(s=>s.title.toLowerCase().includes('impago')));
});
test('reversible QA fixture covers two tenants, lead exclusion, onboarding, Nara and archived dedup',()=>{
 for(const item of [
  'QA_C360_FULL_FLOW_ROLLBACK',
  'QA_E2E_TENANT_TASK_LEAK',
  'QA_E2E_LEAD_AUTODRAFT_ALLOWED',
  'QA_E2E_CROSS_TENANT_ARCHIVE_ALLOWED',
  'QA_E2E_ARCHIVED_DRAFT_RESURRECTED',
  'QA_E2E_MONITOR_RECEIPT_FAILED',
  'QA_E2E_COMPLETED_SHARD_REPLAY_ALLOWED',
  'crm_customer_tasks(account_id,title,due_on,milestone_key,status,created_by)',
  'crm_capture_customer_success_draft(v_a,v_owner',
  'crm_capture_customer_success_autodraft(v_a,v_owner',
  'crm_capture_customer_success_autodraft(v_b,v_owner',
  'crm_cs_monitor_claim(v_owner,v_today',
  'crm_cs_monitor_finish(',
  "sqlerrm<>'QA_C360_FULL_FLOW_ROLLBACK'",
 ])assert.ok(qa.includes(item),item);
 assert.ok(!/https?:\/\//.test(qa));
 assert.ok(!qa.includes('net.http_post'));
});
test('flow never enables external messaging, payroll, payment mutation or creates permanent test users',()=>{
 assert.doesNotMatch(qa,/\b(?:insert into|update|delete from)\s+public\.(?:profiles|stripe_|enterprise_live_|organization_memberships)/i);
 assert.ok(!qa.includes('sendEmail('));
 assert.ok(!qa.includes('stripe.checkout'));
 assert.ok(!qa.includes('auth.users'));
});
