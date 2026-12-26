import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {customerHealthSummary} from '../lib/crm-customer-health.ts';

const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const input=(overrides={})=>({
 adoption:{status:'unknown',score:null},support:{status:'unknown'},
 commercial:null,pulse:{status:'insufficient',csatAverage:null,npsScore:null},
 ...overrides,
});
test('zero or one verified domains never produce a fake customer-health score',()=>{
 const empty=customerHealthSummary(input());
 assert.equal(empty.status,'insufficient');
 assert.equal(empty.score,null);assert.equal(empty.availableDomains,0);
 const single=customerHealthSummary(input({support:{status:'red'}}));
 assert.equal(single.status,'insufficient');assert.equal(single.availableDomains,1);
 assert.ok(single.reasons.some(x=>x.includes('soporte')));
});
test('two independently verified domains permit a descriptive score',()=>{
 const result=customerHealthSummary(input({
  adoption:{status:'green',score:88},support:{status:'green'},
 }));
 assert.equal(result.availableDomains,2);
 assert.ok(result.score>80);
 assert.equal(result.status,'green');
 assert.equal(result.totalDomains,4);
});
test('urgent linked support overrides otherwise high weighted averages',()=>{
 const result=customerHealthSummary(input({
  adoption:{status:'green',score:95},support:{status:'red'},
  commercial:{contractHealth:'active',overallocatedSeats:0},
 }));
 assert.equal(result.status,'red');
 assert.ok(result.score<=34);
});
test('expired internal contract produces a red alert, but never asserts a failed payment',()=>{
 const result=customerHealthSummary(input({
  support:{status:'green'},commercial:{contractHealth:'expired',overallocatedSeats:0},
 }));
 assert.equal(result.status,'red');
 assert.ok(result.reasons.some(x=>x.includes('vigencia vencida')));
 assert.ok(result.domains.find(x=>x.key==='commercial').evidence.includes('no cobros'));
});
test('invalid or missing experience scores have zero weight instead of an invented zero score',()=>{
 const one=customerHealthSummary(input({
  adoption:{status:'yellow',score:50},support:{status:'green'},
 }));
 const two=customerHealthSummary(input({
  adoption:{status:'yellow',score:50},support:{status:'green'},
  pulse:{status:'insufficient',csatAverage:null,npsScore:null},
 }));
 assert.equal(two.score,one.score);
 assert.equal(two.domains[3].score,null);
});
test('reportable opt-in survey adds bounded satisfaction evidence',()=>{
 const h=customerHealthSummary(input({
  support:{status:'green'},commercial:{contractHealth:'active',overallocatedSeats:0},
  pulse:{status:'reportable',csatAverage:4.5,npsScore:50},
 }));
 assert.equal(h.availableDomains,3);
 assert.ok((h.domains[3].score??-1)>70);
});
test('health UI uses native Harkat classes and documents its partial coverage',()=>{
 const page=read('app/admin/direccion/clientes/[accountId]/page.tsx');
 for(const t of ['customerHealthSummary({','id="salud"','health.availableDomains','health.domains.map','crm-card','crm-owner-ui','no una probabilidad de abandono'])
  assert.ok(page.includes(t),t);
});
