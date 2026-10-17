import test from 'node:test';
import assert from 'node:assert/strict';
import {generateReport,simulatedRows,periodBounds,validateRows,MEASURE_KEYS,preciseChangePercent} from '../lib/business-intelligence/engine.mjs';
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
    key:'tickets_created',label:'Tickets creados',unit:'tickets',domain:'support',kind:'flow',value:12,previous:5,changePct:140,comparisonStatus:'valid',coveredDays:2,expectedDays:2,asOfDay:'2026-10-04',previousCoveredDays:2,previousExpectedDays:2,previousAsOfDay:'2026-10-02'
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

test('safe overflow fails closed instead of corrupting revenue or usage',()=>{
 const rows=[row('2026-10-03','revenue_cents',Number.MAX_SAFE_INTEGER,ORG,'north'),row('2026-10-03','revenue_cents',1,ORG,'south')];
 assert.throws(()=>generateReport(rows,{organizationId:ORG,from:'2026-10-03',to:'2026-10-03'}),/UNSAFE_AGGREGATE/);
});
test('selected segment hides other segments from breakdown and exported observations',()=>{
 const rows=[row('2026-10-03','revenue_cents',300,ORG,'north'),row('2026-10-03','revenue_cents',700,ORG,'south')];
 const report=generateReport(rows,{organizationId:ORG,from:'2026-10-03',to:'2026-10-03',segment:'north'});
 assert.deepEqual(report.breakdown.map(r=>r.segment),['north']);
 assert.deepEqual(report.observations.map(r=>r.segment),['north']);
 assert.equal(report.measures.find(m=>m.key==='revenue_cents').value,300);
});
test('indexed 180-day report preserves exact sums with 30k input ceiling',()=>{
 const dates=Array.from({length:180},(_,i)=>new Date(Date.UTC(2026,0,i+1)).toISOString().slice(0,10));
 const rows=dates.flatMap(day=>[row(day,'activity_events',2),row(day,'activity_events',3,ORG,'south')]);
 const result=generateReport(rows,{organizationId:ORG,from:dates[0],to:dates.at(-1)});
 assert.equal(result.measures.find(m=>m.key==='activity_events').value,900);
 assert.equal(result.trend.length,180);
 assert.equal(result.trend.at(-1).values.activity_events,5);
});

test('incomplete flow period does not report a partial total',()=>{
 const r=generateReport([row('2026-10-03','tickets_created',5)],{organizationId:ORG,from:'2026-10-03',to:'2026-10-04'});
 const m=r.measures.find(x=>x.key==='tickets_created');
 assert.equal(m.value,null);assert.equal(m.coveredDays,1);assert.equal(m.expectedDays,2);
});
test('incomplete snapshot falls back to last fully observed date',()=>{
 const rows=[row('2026-10-03','active_employees',10,ORG,'north'),row('2026-10-03','active_employees',5,ORG,'south'),row('2026-10-04','active_employees',12,ORG,'north')];
 const r=generateReport(rows,{organizationId:ORG,from:'2026-10-03',to:'2026-10-04'});
 const m=r.measures.find(x=>x.key==='active_employees');
 assert.equal(m.value,15);assert.equal(m.asOfDay,'2026-10-03');
 assert.equal(r.trend.at(-1).values.active_employees,null);
});
test('missing one segment makes global period flow unknown, not scoped segment',()=>{
 const rows=[row('2026-10-03','tickets_created',3,ORG,'north'),row('2026-10-03','tickets_created',2,ORG,'south'),row('2026-10-04','tickets_created',4,ORG,'north')];
 const all=generateReport(rows,{organizationId:ORG,from:'2026-10-03',to:'2026-10-04'});
 const north=generateReport(rows,{organizationId:ORG,from:'2026-10-03',to:'2026-10-04',segment:'north'});
 assert.equal(all.measures.find(x=>x.key==='tickets_created').value,null);
 assert.equal(north.measures.find(x=>x.key==='tickets_created').value,7);
});

test('full 29,160-row fixture yields indexed 180-day KPIs without dropping organization boundaries',()=>{
 const days=Array.from({length:360},(_,i)=>new Date(Date.UTC(2025,0,i+1)).toISOString().slice(0,10));
 const facts=[];
 for(const day of days)for(let segment=0;segment<9;segment++)for(const metric of MEASURE_KEYS){
  facts.push(row(day,metric,1,ORG,'segment_'+segment));
 }
 assert.equal(facts.length,29160);
 const r=generateReport(facts,{organizationId:ORG,from:days[180],to:days[359]});
 assert.equal(r.measures.find(m=>m.key==='activity_events').value,1620);
 assert.equal(r.measures.find(m=>m.key==='active_employees').value,9);
 assert.equal(r.measures.find(m=>m.key==='activity_events').coveredDays,180);
 assert.equal(r.breakdown.length,9);
 assert.equal(r.observations.length,14580);
});

test('adoption rejects inconsistent counts instead of displaying over 100 percent',()=>{
 const rows=[row('2026-10-01','daily_active_users',12),row('2026-10-01','registered_users',10)];
 assert.throws(()=>generateReport(rows,{organizationId:ORG,from:'2026-10-01',to:'2026-10-01'}),/INCONSISTENT_ADOPTION_COUNTS/);
});
test('valid zero registrations produces unavailable adoption, not division by zero',()=>{
 const rows=[row('2026-10-01','daily_active_users',0),row('2026-10-01','registered_users',0)];
 const r=generateReport(rows,{organizationId:ORG,from:'2026-10-01',to:'2026-10-01'});
 assert.equal(r.adoption.value,null);
});

test('certified overall totals cannot be mixed with additive cohorts',()=>{
 const rows=[
  row('2026-10-03','revenue_cents',100,ORG,'overall'),
  row('2026-10-03','revenue_cents',20,ORG,'north')
 ];
 assert.throws(()=>generateReport(rows,{organizationId:ORG,from:'2026-10-03',to:'2026-10-03'}),/MIXED_OVERALL_SEGMENTS/);
 const single=generateReport([rows[0]],{organizationId:ORG,from:'2026-10-03',to:'2026-10-03'});
 assert.equal(single.measures.find(x=>x.key==='revenue_cents').value,100);
});
test('read contract fails closed for dates outside the requested comparison window',()=>{
 const outOfPeriod=row('2026-09-01','activity_events',1);
 assert.throws(()=>generateReport([outOfPeriod],{organizationId:ORG,from:'2026-10-03',to:'2026-10-03'}),/OUT_OF_RANGE_ROW/);
 const after=row('2026-10-04','activity_events',1);
 assert.throws(()=>generateReport([after],{organizationId:ORG,from:'2026-10-03',to:'2026-10-03'}),/OUT_OF_RANGE_ROW/);
 const prior=row('2026-10-02','activity_events',1);
 const report=generateReport([prior,row('2026-10-03','activity_events',2)],{organizationId:ORG,from:'2026-10-03',to:'2026-10-03'});
 assert.equal(report.measures.find(x=>x.key==='activity_events').previous,1);
});

test('rejects year zero and periods with a comparison window before year 1',()=>{
 assert.throws(()=>periodBounds('0000-01-01','0000-01-02'),/INVALID_DAY/);
 assert.throws(()=>periodBounds('0001-01-01','0001-01-01'),/INVALID_PERIOD/);
 assert.throws(()=>periodBounds('0001-01-02','0001-01-03'),/INVALID_PERIOD/);
 assert.deepEqual(periodBounds('0001-01-02','0001-01-02'),{
  from:'0001-01-02',to:'0001-01-02',days:1,previousFrom:'0001-01-01',previousTo:'0001-01-01'
 });
});

test('historical demo data before 1970 is valid, deterministic, and nonnegative',()=>{
 const rows=simulatedRows(ORG,'1960-01-01','1960-01-07');
 assert.ok(rows.length>0);
 assert.ok(rows.every(r=>r.value>=0&&Number.isSafeInteger(r.value)));
 const report=generateReport(rows,{organizationId:ORG,from:'1960-01-01',to:'1960-01-07'});
 assert.equal(report.trend.length,7);
 const comparison=simulatedRows(ORG,'1960-01-03','1960-01-07');
 assert.deepEqual(rows.filter(r=>r.day==='1960-01-05'),comparison.filter(r=>r.day==='1960-01-05'));
});

test('quality diagnosis distinguishes missing measures, incomplete flows and stale snapshots',()=>{
 const rows=[
  row('2026-10-01','tickets_created',2),
  row('2026-10-02','active_employees',12),
  row('2026-10-01','active_employees',10),
  row('2026-10-01','registered_users',30),
  row('2026-10-01','daily_active_users',5)
 ];
 const report=generateReport(rows,{organizationId:ORG,from:'2026-10-02',to:'2026-10-03'});
 assert.equal(report.quality.totalMeasures,MEASURE_KEYS.length);
 assert.ok(report.quality.missingMeasures.includes('tickets_created'));
 assert.ok(report.quality.incompleteFlows.includes('tickets_created'));
 assert.ok(report.quality.staleSnapshots.includes('active_employees'));
 assert.equal(report.quality.adoptionAvailable,false);
 assert.equal(report.quality.availableMeasures,1);
});
test('fully simulated periods have no missing measures and adoption exists',()=>{
 const data=simulatedRows(ORG,'2026-10-01','2026-10-03');
 const report=generateReport(data,{organizationId:ORG,from:'2026-10-01',to:'2026-10-03'});
 assert.equal(report.quality.availableMeasures,MEASURE_KEYS.length);
 assert.deepEqual(report.quality.missingMeasures,[]);
 assert.deepEqual(report.quality.incompleteFlows,[]);
 assert.deepEqual(report.quality.staleSnapshots,[]);
 assert.equal(report.quality.adoptionAvailable,true);
});

test('stale snapshot observations never produce misleading period deltas',()=>{
 const currentStale=generateReport([
  row('2026-10-01','active_employees',10),
  row('2026-10-02','active_employees',20),
  row('2026-10-03','active_employees',24)
 ],{organizationId:ORG,from:'2026-10-03',to:'2026-10-04'}).measures.find(m=>m.key==='active_employees');
 assert.equal(currentStale.comparisonStatus,'stale_current');
 assert.equal(currentStale.value,24);
 assert.equal(currentStale.previous,20);
 assert.equal(currentStale.changePct,null);
 const priorStale=generateReport([
  row('2026-10-01','active_customers',20),
  row('2026-10-04','active_customers',30)
 ],{organizationId:ORG,from:'2026-10-03',to:'2026-10-04'}).measures.find(m=>m.key==='active_customers');
 assert.equal(priorStale.comparisonStatus,'stale_previous');
 assert.equal(priorStale.changePct,null);
 assert.equal(priorStale.previousAsOfDay,'2026-10-01');
 assert.equal(priorStale.previousCoveredDays,1);
});
test('zero previous baseline is explained and aligned snapshots compare',()=>{
 const measures=generateReport([
  row('2026-10-03','active_employees',10),row('2026-10-04','active_employees',12),
  row('2026-10-03','tickets_created',0),row('2026-10-04','tickets_created',1)
 ],{organizationId:ORG,from:'2026-10-04',to:'2026-10-04'}).measures;
 assert.equal(measures.find(m=>m.key==='active_employees').comparisonStatus,'valid');
 assert.equal(measures.find(m=>m.key==='active_employees').changePct,20);
 assert.equal(measures.find(m=>m.key==='tickets_created').comparisonStatus,'zero_baseline');
 assert.equal(measures.find(m=>m.key==='tickets_created').changePct,null);
});

test('change percent is rounded with exact integers and never hides overflow',()=>{
 assert.equal(preciseChangePercent(4,3),33.3);
 assert.equal(preciseChangePercent(12,10),20);
 assert.equal(preciseChangePercent(2001,2000),0.1);
 assert.equal(preciseChangePercent(1999,2000),0);
 assert.equal(preciseChangePercent(0,10),-100);
 assert.equal(preciseChangePercent(Number.MAX_SAFE_INTEGER,1),null);
 assert.throws(()=>preciseChangePercent(1,0),/INVALID_CHANGE_INPUT/);
 assert.throws(()=>preciseChangePercent(-1,5),/INVALID_CHANGE_INPUT/);
});
test('unrepresentable percent change marks the summary without losing source values',()=>{
 const measures=generateReport([
  row('2026-10-01','revenue_cents',1),
  row('2026-10-02','revenue_cents',Number.MAX_SAFE_INTEGER)
 ],{organizationId:ORG,from:'2026-10-02',to:'2026-10-02'}).measures;
 const revenue=measures.find(m=>m.key==='revenue_cents');
 assert.equal(revenue.previous,1);
 assert.equal(revenue.value,Number.MAX_SAFE_INTEGER);
 assert.equal(revenue.comparisonStatus,'unsafe_ratio');
 assert.equal(revenue.changePct,null);
});

test('quality distinguishes comparable changes from KPI values that are available',()=>{
 const report=generateReport([
  row('2026-10-02','active_employees',10),
  row('2026-10-03','active_employees',11),
  row('2026-10-03','revenue_cents',0),
  row('2026-10-04','revenue_cents',6)
 ],{organizationId:ORG,from:'2026-10-03',to:'2026-10-04'});
 assert.equal(report.quality.availableMeasures,2);
 assert.equal(report.quality.comparableMeasures,0);
 assert.ok(report.quality.notComparableMeasures.includes('active_employees'));
 assert.ok(report.quality.notComparableMeasures.includes('revenue_cents'));
 assert.equal(report.quality.notComparableMeasures.length,MEASURE_KEYS.length);
});

test('adoption cannot divide different cohorts when aggregate count exists',()=>{
 const r=generateReport([
  row('2026-10-01','daily_active_users',4,ORG,'north'),
  row('2026-10-01','registered_users',20,ORG,'south')
 ],{organizationId:ORG,from:'2026-10-01',to:'2026-10-01'});
 assert.equal(r.adoption.value,null);
 assert.equal(r.quality.adoptionAvailable,false);
 assert.equal(r.trend[0].adoptionRatePct,null);
});
test('adoption accepts matching daily cohorts and rounds exact ratios',()=>{
 const r=generateReport([
  row('2026-10-01','daily_active_users',1,ORG,'north'),
  row('2026-10-01','registered_users',6,ORG,'north'),
  row('2026-10-01','daily_active_users',1,ORG,'south'),
  row('2026-10-01','registered_users',6,ORG,'south')
 ],{organizationId:ORG,from:'2026-10-01',to:'2026-10-01'});
 assert.equal(r.adoption.value,16.7);
 const large=generateReport([
  row('2026-10-01','daily_active_users',Number.MAX_SAFE_INTEGER-1,ORG,'overall'),
  row('2026-10-01','registered_users',Number.MAX_SAFE_INTEGER,ORG,'overall')
 ],{organizationId:ORG,from:'2026-10-01',to:'2026-10-01'});
 assert.equal(large.adoption.value,100);
});

test('aggregate adoption cannot conceal an impossible subcohort (>100% active)',()=>{
 const rows=[
  row('2026-10-01','daily_active_users',10,ORG,'north'),
  row('2026-10-01','registered_users',5,ORG,'north'),
  row('2026-10-01','daily_active_users',0,ORG,'south'),
  row('2026-10-01','registered_users',95,ORG,'south')
 ];
 assert.throws(()=>generateReport(rows,{organizationId:ORG,from:'2026-10-01',to:'2026-10-01'}),/INCONSISTENT_ADOPTION_COUNTS/);
});

test('zero registered with positive active users fails closed for a selected cohort',()=>{
 const data=[row('2026-10-01','daily_active_users',1),row('2026-10-01','registered_users',0)];
 assert.throws(()=>generateReport(data,{organizationId:ORG,from:'2026-10-01',to:'2026-10-01',segment:'north'}),/INCONSISTENT_ADOPTION_COUNTS/);
 assert.throws(()=>generateReport(data,{organizationId:ORG,from:'2026-10-01',to:'2026-10-01'}),/INCONSISTENT_ADOPTION_COUNTS/);
});
test('zero registered and zero daily active remains unavailable without invalidating report',()=>{
 const rows=[row('2026-10-01','daily_active_users',0),row('2026-10-01','registered_users',0)];
 const r=generateReport(rows,{organizationId:ORG,from:'2026-10-01',to:'2026-10-01',segment:'north'});
 assert.equal(r.adoption.value,null);
 assert.equal(r.quality.adoptionAvailable,false);
});
test('zero registration in one cohort with active users cannot be hidden by another cohort',()=>{
 const rows=[
  row('2026-10-01','daily_active_users',1,ORG,'north'),
  row('2026-10-01','registered_users',0,ORG,'north'),
  row('2026-10-01','daily_active_users',2,ORG,'south'),
  row('2026-10-01','registered_users',20,ORG,'south')
 ];
 assert.throws(()=>generateReport(rows,{organizationId:ORG,from:'2026-10-01',to:'2026-10-01'}),/INCONSISTENT_ADOPTION_COUNTS/);
});


test('historical populations fail closed even when outside visible trend and prior comparison day',()=>{
 const rows=[
  row('2026-09-29','daily_active_users',9,ORG,'north'),
  row('2026-09-29','registered_users',2,ORG,'north'),
  row('2026-10-02','daily_active_users',1,ORG,'north'),
  row('2026-10-02','registered_users',5,ORG,'north')
 ];
 assert.throws(()=>generateReport(rows,{organizationId:ORG,from:'2026-10-02',to:'2026-10-03'}),/INCONSISTENT_ADOPTION_COUNTS/);
});
test('invalid same-day population in a nonselected segment still rejects the dataset',()=>{
 const data=[
  row('2026-10-02','registered_users',100,ORG,'north'),
  row('2026-10-02','daily_active_users',10,ORG,'north'),
  row('2026-10-02','registered_users',1,ORG,'south'),
  row('2026-10-02','daily_active_users',2,ORG,'south')
 ];
 assert.throws(()=>generateReport(data,{organizationId:ORG,from:'2026-10-02',to:'2026-10-02',segment:'north'}),/INCONSISTENT_ADOPTION_COUNTS/);
});
test('historical partial observations stay unknown instead of inventing missing zeroes',()=>{
 const rows=[
  row('2026-10-01','daily_active_users',5,ORG,'north'),
  row('2026-10-02','daily_active_users',1,ORG,'north'),
  row('2026-10-02','registered_users',10,ORG,'north')
 ];
 const result=generateReport(rows,{organizationId:ORG,from:'2026-10-02',to:'2026-10-02'});
 assert.equal(result.adoption.value,10);
 assert.equal(result.adoption.previous,null);
});

test('quality explicitly counts complete flows in both reporting windows',()=>{
 const report=generateReport([
  row('2026-10-01','activity_events',5),
  row('2026-10-02','activity_events',7),
  row('2026-10-03','activity_events',8),
  row('2026-10-04','activity_events',9),
  row('2026-10-01','tickets_created',1),
  row('2026-10-02','tickets_created',0),
  row('2026-10-03','tickets_created',2)
 ],{organizationId:ORG,from:'2026-10-03',to:'2026-10-04'});
 assert.equal(report.quality.totalFlows,4);
 assert.equal(report.quality.completeCurrentFlows,1);
 assert.equal(report.quality.completePreviousFlows,2);
 assert.ok(report.quality.incompleteFlows.includes('tickets_created'));
 assert.ok(!report.quality.incompletePreviousFlows.includes('tickets_created'));
 assert.ok(report.quality.incompletePreviousFlows.includes('revenue_cents'));
 const complete=generateReport(simulatedRows(ORG,'2026-10-03','2026-10-04'),
  {organizationId:ORG,from:'2026-10-03',to:'2026-10-04'});
 assert.equal(complete.quality.completeCurrentFlows,4);
 assert.equal(complete.quality.completePreviousFlows,4);
 assert.deepEqual(complete.quality.incompletePreviousFlows,[]);
});
