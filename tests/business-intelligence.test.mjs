import test from 'node:test';
import assert from 'node:assert/strict';
import {generateReport,simulatedRows,periodBounds,validateRows} from '../lib/business-intelligence/engine.mjs';
const ORG='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const B='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const row=(day,metric,value,organization_id=ORG,segment='north')=>({day,metric,value,organization_id,segment});
test('inclusive period and previous window, including leap day',()=>{
  assert.deepEqual(periodBounds('2024-02-28','2024-03-01'),{from:'2024-02-28',to:'2024-03-01',days:3,previousFrom:'2024-02-25',previousTo:'2024-02-27'});
  assert.throws(()=>periodBounds('2024-02-30','2024-03-01'),/INVALID_DAY/);
  assert.throws(()=>periodBounds('2026-04-01','2026-03-31'),/INVALID_PERIOD/);
});
test('flows sum, snapshots latest day, period comparisons precise',()=>{
  const rows=[
    row('2026-10-01','tickets_created',2),row('2026-10-02','tickets_created',3),
    row('2026-10-03','tickets_created',8),row('2026-10-04','tickets_created',4),
    row('2026-10-01','active_employees',12),row('2026-10-02','active_employees',15),
    row('2026-10-03','active_employees',18),row('2026-10-04','active_employees',20),
    row('2026-10-04','daily_active_users',5),row('2026-10-04','registered_users',20)
  ];
  const report=generateReport(rows,{organizationId:ORG,from:'2026-10-03',to:'2026-10-04',source:'live'});
  assert.deepEqual(report.measures.find(x=>x.key==='tickets_created'),{
    key:'tickets_created',label:'Tickets creados',unit:'tickets',domain:'support',kind:'flow',value:12,previous:5,changePct:140
  });
  assert.equal(report.measures.find(x=>x.key==='active_employees').value,20);
  assert.equal(report.measures.find(x=>x.key==='active_employees').previous,15);
  assert.equal(report.adoption.value,25);
  assert.equal(report.measures.find(x=>x.key==='revenue_cents').value,null);
});
test('strict tenant validation aborts entire dataset rather than hiding mixed data',()=>{
  assert.throws(()=>generateReport([row('2026-10-03','tickets_created',1),row('2026-10-03','tickets_resolved',1,B)],{organizationId:ORG,from:'2026-10-03',to:'2026-10-03'}),/TENANT_SCOPE_VIOLATION/);
});
test('duplicate daily measures and negative or fractional values are forbidden',()=>{
 const r=row('2026-10-03','revenue_cents',100);
 assert.throws(()=>validateRows([r,r],ORG),/DUPLICATE_DAILY_MEASURE/);
 assert.throws(()=>validateRows([{...r,value:-2}],ORG),/INVALID_VALUE/);
 assert.throws(()=>validateRows([{...r,value:0.5}],ORG),/INVALID_VALUE/);
 assert.throws(()=>validateRows([{...r,metric:'secret_field'}],ORG),/UNSUPPORTED_MEASURE/);
});
test('segment selection never exposes other segment totals',()=>{
 const rows=[row('2026-10-03','revenue_cents',800,ORG,'north'),row('2026-10-03','revenue_cents',200,ORG,'south')];
 const all=generateReport(rows,{organizationId:ORG,from:'2026-10-03',to:'2026-10-03'});
 const north=generateReport(rows,{organizationId:ORG,from:'2026-10-03',to:'2026-10-03',segment:'north'});
 assert.equal(all.measures.find(x=>x.key==='revenue_cents').value,1000);
 assert.equal(north.measures.find(x=>x.key==='revenue_cents').value,800);
 assert.equal(north.observations.length,1);
});
test('simulated dataset explicitly tagged and reproducible',()=>{
 const a=simulatedRows(ORG,'2026-10-01','2026-10-07');
 assert.deepEqual(a,simulatedRows(ORG,'2026-10-01','2026-10-07'));
 const shifted=simulatedRows(ORG,'2026-10-03','2026-10-07');
 assert.deepEqual(a.filter(r=>r.day==='2026-10-05'),shifted.filter(r=>r.day==='2026-10-05'));
 const report=generateReport(a,{organizationId:ORG,from:'2026-10-01',to:'2026-10-07',source:'simulated'});
 assert.equal(report.source,'simulated');
 assert.ok(report.measures.some(x=>x.value!==null));
 assert.equal(report.trend.length,7);
});
