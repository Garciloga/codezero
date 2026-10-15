import test from 'node:test';
import assert from 'node:assert/strict';
import {monthlyReport,monthlyCompletions,monthlyCsv} from '../lib/monthly-team-report.ts';
import {DEFAULT_JOB_PROFILES} from '../lib/competency-matrix.ts';
const now=new Date('2026-10-15T12:00:00Z'), start=Date.parse('2026-10-01'), cutoff=now.getTime();
const person=(id,profile=null)=>({user_id:id,display_name:id,profile});
const evidence=(id,changes={})=>({id,user_id:'u',organization_id:'org',activity_key:id,independent_key:id,kind:'deliverable',competency_scores:{communication:3},assistance:'independent',review_source:'manager',observed_at:'2026-09-05T12:00:00Z',critical_errors:[],...changes});
const three=(user='u',changes={})=>[1,2,3].map(n=>evidence(user+n,{user_id:user,...changes}));
const run=(h,l=[],assignments=[],catalog=[])=>monthlyCompletions('u',h,l,assignments,catalog,start,cutoff);
const competency=r=>r.competencies.find(c=>c.key==='communication');
test('same-person comparison does not report a decline when a beginner joins',()=>{
 const h=[...three(),...three('new',{observed_at:'2026-10-10',assistance:'recognition',competency_scores:{communication:1}})];
 const c=competency(monthlyReport('2026-10',[person('u'),person('new')],h,[],now));
 assert.equal(c.average,2);assert.equal(c.change,0);assert.equal(c.evidencePeople,2);assert.equal(c.comparedPeople,1);
});
test('self and automatic practice do not establish a reviewed monthly level or completion',()=>{
 for(const source of ['self','auto']){
  const report=monthlyReport('2026-10',[person('u')],three('u',{review_source:source,observed_at:'2026-10-02'}),[],now);
  assert.equal(competency(report).average,null);assert.equal(report.completed,0);assert.deepEqual(report.strengths,[]);
 }
});
test('missing evidence is not a gap, and high observed levels are not weaknesses',()=>{
 const profile=DEFAULT_JOB_PROFILES.find(p=>p.position_key==='customer_success');
 assert.deepEqual(monthlyReport('2026-10',[person('u',profile)],[],[],now).gaps,[]);
 const report=monthlyReport('2026-10',[person('u',profile)],three(),[],now);
 assert.equal(competency(report).gapPeople,0);assert.deepEqual(report.gaps,[]);
});
test('a demonstrated gap below an editorial expectation is reported',()=>{
 const h=three('u',{assistance:'recognition',competency_scores:{communication:1}});
 const report=monthlyReport('2026-10',[person('u',DEFAULT_JOB_PROFILES.find(p=>p.position_key==='customer_success'))],h,[],now);
 assert.equal(competency(report).gapPeople,1);assert.equal(report.gaps[0].key,'communication');assert.deepEqual(report.strengths,[]);
});
test('reviewed low-scoring or critical-error evidence cannot hide an overdue assignment',()=>{
 const a=[{user_id:'u',activity_key:'task',due_at:'2026-10-01'}];
 for(const changes of [{competency_scores:{communication:2}},{critical_errors:['invented_commitment']},{competency_scores:{}},{competency_scores:{communication:NaN}},{competency_scores:{communication:8}}]){
  assert.deepEqual(run([evidence('task',{observed_at:'2026-10-05',...changes})],[],a),{completed:0,overdue:1});
 }
});
test('legacy snapshots cannot override a failed human review even when newer or tied',()=>{
 const failed=evidence('task',{observed_at:'2026-10-05',critical_errors:['error']});
 for(const date of ['2026-10-05','2026-10-06'])assert.equal(run([failed],[{user_id:'u',activity_key:'task',completed:true,observed_at:date}]).completed,0);
});
test('opposing reviews at the same instant fail closed in every input order',()=>{
 const pass=evidence('p',{activity_key:'task',observed_at:'2026-10-05'}),fail={...pass,id:'f',critical_errors:['error']};
 assert.equal(run([pass,fail]).completed,0);assert.equal(run([fail,pass]).completed,0);
});
test('newer human revision reopens and subsequent passing review closes once',()=>{
 const a=evidence('p',{activity_key:'task',observed_at:'2026-10-03'}),b={...a,id:'f',observed_at:'2026-10-04',critical_errors:['error']},c={...a,id:'r',observed_at:'2026-10-05'};
 assert.equal(run([b,a]).completed,0);assert.equal(run([c,b,a]).completed,1);
});
test('invalid/future timestamps and other people do not contribute',()=>{
 const h=['invalid','2026-10-16'].map(observed_at=>evidence(observed_at,{observed_at}));
 h.push(evidence('other',{user_id:'other',observed_at:'2026-10-03'}));assert.deepEqual(run(h),{completed:0,overdue:0});
 const report=monthlyReport('2026-10',[person('u')],h,[],now);assert.equal(competency(report).average,null);
});
test('calendar cutoff is shared with completion and historical months are bounded',()=>{
 const h=three('u',{observed_at:'2026-10-31T23:59:59.999Z'});
 assert.equal(monthlyReport('2026-10',[person('u')],h,[],now).completed,0);
 assert.equal(monthlyReport('2026-10',[person('u')],h,[],new Date('2026-11-02')).completed,3);
 assert.equal(monthlyReport('2026-09',[person('u')],h,[],now).completed,0);
});
test('numeric legacy keys merge through the catalog and duplicate assignments count once',()=>{
 const a={user_id:'u',activity_key:'route_unit:7',due_at:'2026-10-01'};
 const h=[evidence('task',{observed_at:'2026-10-05'})],legacy=[{user_id:'u',activity_key:'route_unit:7',completed:true,observed_at:'2026-10-06'}];
 assert.deepEqual(run(h,legacy,[a,a],[{id:7,content_key:'task'}]),{completed:1,overdue:0});
 assert.deepEqual(run([],[],[a,a]),{completed:0,overdue:1});
});
test('legacy-only historic completions retain compatibility and later revocation',()=>{
 const a={user_id:'u',activity_key:'lesson:1',completed:true,observed_at:'2026-10-03'};
 assert.equal(run([],[a]).completed,1);assert.equal(run([],[a,{...a,completed:false,observed_at:'2026-10-04'}]).completed,0);
});
test('CSV shows missing evidence, protects formulas and matches reviewed per-person deltas',()=>{
 const h=three();const report=monthlyReport('2026-10',[{...person('u'),display_name:'=HYPERLINK("test")'},person('new')],h,[],now),csv=monthlyCsv(report,s=>s);
 assert.match(csv,/"'=HYPERLINK/);assert.match(csv,/"new","Comunicación con el cliente","Sin evidencia suficiente",""/);
 assert.equal(competency(report).change,0);
});
