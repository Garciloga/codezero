import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {customerSuccessPriorities} from '../lib/crm-customer-success-priorities.ts';

const base=()=>({
 adoption:{status:'unknown'},support:{status:'unknown'},commercial:null,
 onboarding:{established:0,completed:0,partial:true},
});
test('unknown evidence never fabricates churn, payment failure or satisfaction',()=>{
 assert.deepEqual(customerSuccessPriorities(base()),[]);
 const s=customerSuccessPriorities({...base(),onboarding:{established:0,completed:0,partial:false}});
 assert.deepEqual(s.map(x=>x.key),['onboarding_create']);
});
test('urgent support and expired internal contract outrank adoption suggestions',()=>{
 const items=customerSuccessPriorities({
  ...base(),support:{status:'red'},adoption:{status:'red'},
  commercial:{contractHealth:'expired',overallocatedSeats:0},
 });
 assert.deepEqual(items.slice(0,2).map(x=>x.priority),['critical','critical']);
 assert.ok(items.find(x=>x.key==='adoption_critical'));
});
test('license over-allocation and renewal proximity are actionable from registered facts',()=>{
 const items=customerSuccessPriorities({
  ...base(),commercial:{contractHealth:'due_soon',overallocatedSeats:3},
 });
 assert.deepEqual(items.map(x=>x.key),['renewal_due','seats_overallocated']);
});
test('support and adoption warnings produce follow-up without creating actual tasks',()=>{
 const items=customerSuccessPriorities({
  ...base(),support:{status:'yellow'},adoption:{status:'yellow'},
  onboarding:{established:4,completed:2,partial:false},
 });
 assert.equal(items.filter(x=>x.priority==='medium').length,3);
 assert.equal(items.length,3);
});
test('Customer Success priorities stay owner-only in the same Harkat view',()=>{
 const page=readFileSync(new URL('../app/admin/direccion/clientes/[accountId]/page.tsx',import.meta.url),'utf8');
 const rule=readFileSync(new URL('../lib/crm-customer-success-priorities.ts',import.meta.url),'utf8');
 for(const tok of ["role!=='owner'","customerSuccessPriorities(","id=\"prioridades\"","crm-owner-ui","crm-card","No crean tareas ni envían correos automáticamente"])assert.ok(page.includes(tok),tok);
 assert.doesNotMatch(rule,/fetch\(|sendEmail\(|stripe\.|createAdminSupabase\(/);
});

test('only reportable CSAT/NPS data can suggest a customer-experience follow-up',()=>{
 const noSample=customerSuccessPriorities({...base(),pulse:{
  status:'insufficient',csatAverage:null,npsScore:null,
 }});
 assert.deepEqual(noSample,[]);
 const lowCsat=customerSuccessPriorities({...base(),pulse:{
  status:'reportable',csatAverage:2.6,npsScore:-30,
 }});
 assert.equal(lowCsat[0].key,'customer_feedback_csat');
 assert.equal(lowCsat[0].priority,'high');
 const poorRecommendation=customerSuccessPriorities({...base(),pulse:{
  status:'reportable',csatAverage:4.1,npsScore:-12,
 }});
 assert.equal(poorRecommendation[0].key,'customer_feedback_nps');
 assert.equal(poorRecommendation[0].priority,'medium');
});
