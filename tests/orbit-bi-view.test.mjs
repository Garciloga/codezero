import test from 'node:test';
import assert from 'node:assert/strict';
import {orbitBusinessView} from '../lib/orbit-bi-view.ts';
import {ORBIT_BI_ORG as org,orbitBIFixture as fixture} from './fixtures/orbit-bi-fixture.mjs';
const metric=(view,key)=>view.measures.find(m=>m.key===key);

test('BI presentation only accepts live organization-wide reports from the authorized tenant',()=>{
 const report=fixture();
 for(const changed of [{source:'simulated'},{organizationId:'another-org'},{selectedSegment:'org_total'}])assert.equal(orbitBusinessView({...report,...changed},org),null);
 assert.ok(orbitBusinessView(report,org));
});
test('BI view preserves canonical summary and comparison without recalculation',()=>{
 const report=fixture(),view=orbitBusinessView(report,org),events=report.measures.find(m=>m.key==='activity_events');
 assert.deepEqual([metric(view,'activity_events').value,metric(view,'activity_events').previous,metric(view,'activity_events').change],[events.value,events.previous,events.changePct]);
 assert.equal(events.changePct,100);assert.equal(metric(view,'daily_active_users').kind,'snapshot');
});
test('serialization allowlist drops raw observations, cohort and billing metadata',()=>{
 const report=fixture();report.observations.push({private:'PRIVATE_RAW'});report.breakdown.push({private:'PRIVATE_COHORT'});report.bounds.private='PRIVATE_BOUNDS';
 report.measures[0].label='PRIVATE_LABEL';report.measures.push({key:'revenue_cents',value:987654321,label:'PRIVATE_BILLING'});
 const output=JSON.stringify(orbitBusinessView(report,org));
 for(const secret of ['PRIVATE_','987654321','observations','breakdown','revenue_cents','org_total'])assert.ok(!output.includes(secret));
});
test('empty real report retains missing values rather than introducing zero',()=>{
 const view=orbitBusinessView(fixture(()=>[]),org);
 assert.ok(view.measures.every(m=>m.value===null&&m.change===null));
 assert.ok(view.trend.every(p=>Object.values(p.values).every(v=>v===null)));
});
test('an observed zero remains zero while unavailable comparison stays missing',()=>{
 const report=fixture(rows=>rows.filter(r=>r.day>='2026-10-03').map(r=>({...r,value:0}))),view=orbitBusinessView(report,org);
 assert.equal(metric(view,'activity_events').value,0);assert.equal(metric(view,'activity_events').previous,null);
 assert.equal(metric(view,'activity_events').change,null);assert.equal(view.trend[0].values.activity_events,0);
});
test('zero baseline does not become an invented percentage change',()=>{
 const view=orbitBusinessView(fixture(rows=>rows.map(r=>r.day<'2026-10-03'?{...r,value:0}:r)),org);
 assert.equal(metric(view,'activity_events').status,'zero_baseline');assert.equal(metric(view,'activity_events').change,null);
});
test('partial flows preserve null totals and canonical coverage',()=>{
 const view=orbitBusinessView(fixture(rows=>rows.filter(r=>!(r.day==='2026-10-03'&&r.metric==='activity_events'))),org),events=metric(view,'activity_events');
 assert.equal(events.value,null);assert.deepEqual([events.coveredDays,events.expectedDays],[1,2]);assert.equal(events.change,null);
 assert.equal(view.trend[0].values.activity_events,null);assert.equal(view.trend[1].values.activity_events,10);
});
test('stale snapshot remains labeled with its actual as-of day and no comparable variation',()=>{
 const view=orbitBusinessView(fixture(rows=>rows.filter(r=>!(r.day==='2026-10-04'&&r.metric==='active_employees'))),org),employees=metric(view,'active_employees');
 assert.equal(employees.value,15);assert.equal(employees.asOfDay,'2026-10-03');assert.equal(employees.status,'stale_current');assert.equal(employees.change,null);
});
test('bounds must match the existing BI calendar contract',()=>{
 const report=fixture();
 for(const bounds of [{...report.bounds,days:90},{...report.bounds,from:'2026-02-30'},{...report.bounds,previousFrom:'2026-09-01'}])assert.equal(orbitBusinessView({...report,bounds},org),null);
});
test('duplicate, missing and out-of-window trend days fail closed',()=>{
 const report=fixture();
 for(const trend of [[report.trend[0],report.trend[0]],report.trend.slice(1),[{...report.trend[0],day:'2026-10-05'},report.trend[1]]])assert.equal(orbitBusinessView({...report,trend},org),null);
});
test('invalid numbers never become plotted or comparable observations',()=>{
 const report=fixture();report.measures.find(m=>m.key==='activity_events').value=Infinity;report.trend[0].values.activity_events=-1;
 const view=orbitBusinessView(report,org);assert.equal(metric(view,'activity_events').value,null);assert.equal(metric(view,'activity_events').change,null);assert.equal(view.trend[0].values.activity_events,null);
});
test('duplicate summaries do not arbitrarily select one authoritative value',()=>{
 const report=fixture();report.measures.push({...report.measures.find(m=>m.key==='activity_events'),value:999});
 assert.equal(metric(orbitBusinessView(report,org),'activity_events').value,null);
});
test('all four existing export links preserve period and live aggregate scope',()=>{
 const view=orbitBusinessView(fixture(),org);assert.equal(view.exports.length,4);
 for(const item of [{href:view.reportHref},...view.exports]){
  const url=new URL(item.href,'https://fixture.invalid');assert.equal(url.searchParams.get('from'),'2026-10-03');assert.equal(url.searchParams.get('to'),'2026-10-04');
  assert.equal(url.searchParams.get('mode'),'live');assert.equal(url.searchParams.get('segment'),'all');assert.ok(url.pathname.includes(org));assert.notEqual(url.searchParams.get('scope'),'detail');
 }
});
test('presentation does not mutate the canonical report',()=>{
 const report=fixture();const before=structuredClone(report);orbitBusinessView(report,org);assert.deepEqual(report,before);
});
