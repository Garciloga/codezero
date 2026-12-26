import test from 'node:test';
import assert from 'node:assert/strict';
import {COMPETENCIES} from '../lib/competency-matrix.ts';
import {simulateCohortLearningCapacity} from '../lib/detroid/competency-twin-cohort.ts';

const AT='2026-10-27T05:00:00.000Z',NOW=new Date(AT);
const KEYS=Object.keys(COMPETENCIES);
function member(n){
 return {userId:'person-'+n,organizationId:'org-1',view:{
   context:{kind:'organization',id:'org-1'},contractVersion:1,
   readAt:AT,profileVersion:1,
   competencies:KEYS.map(key=>({
     key,name:COMPETENCIES[key],validatedLevel:key==='diagnosis'&&n<6?3:null,
     independentCaseCount:key==='diagnosis'&&n<6?3:0,
     evidenceCount:key==='diagnosis'&&n<6?3:0,
     sourceRefs:key==='diagnosis'&&n<6?['a-'+n,'b-'+n,'c-'+n]:[],
     lastReviewedAt:key==='diagnosis'&&n<6?'2026-10-27T04:00:00.000Z':null,
   })),
 }};
}
function fixture(){
 return {viewer:{actorUserId:'lead-1',organizationId:'org-1',
   canReadAggregateLearningCoverage:true},
  snapshot:{organizationId:'org-1',cohortKey:'team-1',asOf:AT,
   complete:true,members:Array.from({length:12},(_,n)=>member(n))},
  scenarios:[{id:'as-is',seats:[]},{id:'train',seats:[{competency:'planning',count:5}]}],
  now:NOW};
}
const run=f=>simulateCohortLearningCapacity(f);
test('G-cohort-1: aggregated count released only when both privacy sides have at least 5',()=>{
 const x=run(fixture());
 const diagnosis=x.baseline.find(c=>c.competency==='diagnosis');
 assert.equal(diagnosis.privacy,'released');
 assert.equal(diagnosis.observedReviewedCoverage,6);
 assert.equal(diagnosis.insufficientOrUnknown,6);
 assert.equal(x.population.eligibleMembers,12);
});
test('G-cohort-2: 1-4 observed sources and their complements are suppressed',()=>{
 const f=fixture();
 for(let n=0;n<12;n++){
   const row=f.snapshot.members[n].view.competencies.find(x=>x.key==='diagnosis');
   row.validatedLevel=n<2?3:null;
   row.independentCaseCount=n<2?3:0;
   row.evidenceCount=n<2?3:0;
   row.sourceRefs=n<2?['a-'+n,'b-'+n,'c-'+n]:[];
   row.lastReviewedAt=n<2?'2026-10-27T04:00:00.000Z':null;
 }
 const x=run(f).baseline.find(c=>c.competency==='diagnosis');
 assert.equal(x.privacy,'suppressed_small_cell');
 assert.equal(x.observedReviewedCoverage,null);
 assert.equal(x.insufficientOrUnknown,null);
});
test('G-cohort-3: 9 of 12 covered also suppressed to protect small complement',()=>{
 const f=fixture();
 for(let n=0;n<12;n++){
   const r=f.snapshot.members[n].view.competencies.find(x=>x.key==='diagnosis');
   r.validatedLevel=n<9?3:null;r.independentCaseCount=n<9?3:0;
   r.evidenceCount=n<9?3:0;
   r.sourceRefs=n<9?['a-'+n,'b-'+n,'c-'+n]:[];
   r.lastReviewedAt=n<9?'2026-10-27T04:00:00.000Z':null;
 }
 const x=run(f).baseline.find(c=>c.competency==='diagnosis');
 assert.equal(x.privacy,'suppressed_small_cell');
});
test('G-cohort-4: absence of evidence is not represented as performance failure',()=>{
 const x=run(fixture());
 const c=x.baseline.find(i=>i.competency==='planning');
 assert.equal(c.privacy,'suppressed_small_cell');
 assert.equal(c.observedReviewedCoverage,null);
 assert.equal(c.measurement,'canonical_evidence_coverage_only');
 assert.equal(x.forecastPerformance,false);
 assert.equal(x.rankPeople,false);
 assert.equal(x.personnelDecisionAllowed,false);
});
test('G-cohort-5: projected training seats do not become validated people',()=>{
 const x=run(fixture()),scenario=x.scenarios.find(s=>s.id==='train');
 assert.deepEqual(scenario.trainingSeatCapacity,[{competency:'planning',seats:5}]);
 assert.equal(scenario.possibleFutureValidatedMembers,null);
 assert.equal(scenario.expectedProductivity,null);
 assert.equal(scenario.assignsTraining,false);
 assert.equal(x.changesLearningRecords,false);
});
test('G-cohort-6: smaller cohorts are refused instead of bypassing suppression',()=>{
 const f=fixture();f.snapshot.members=f.snapshot.members.slice(0,9);
 assert.throws(()=>run(f),/COHORT_UNAVAILABLE/);
});
test('G-cohort-7: unauthorized manager and different org are forbidden',()=>{
 const f=fixture();f.viewer.canReadAggregateLearningCoverage=false;
 assert.throws(()=>run(f),/FORBIDDEN/);
 f.viewer.canReadAggregateLearningCoverage=true;
 f.snapshot.organizationId='org-2';
 assert.throws(()=>run(f),/COHORT_SNAPSHOT_UNAVAILABLE/);
});
test('G-cohort-8: foreign and duplicate participants cannot enter aggregation',()=>{
 const f=fixture();f.snapshot.members[0].organizationId='org-2';
 assert.throws(()=>run(f),/INVALID_COHORT_MEMBER/);
 f.snapshot.members[0]=member(0);f.snapshot.members[1]=member(0);
 assert.throws(()=>run(f),/INVALID_COHORT_MEMBER/);
});
test('G-cohort-9: mixed timestamps, context and incomplete coverage are refused',()=>{
 const f=fixture();f.snapshot.members[0].view.readAt='2026-10-27T04:59:30.000Z';
 assert.throws(()=>run(f),/INVALID_COHORT_MEMBER/);
 f.snapshot.members[0]=member(0);
 f.snapshot.members[0].view.competencies=[];
 assert.throws(()=>run(f),/INVALID_COHORT_MEMBER/);
 f.snapshot.members[0]=member(0);
 f.snapshot.members[0].view.context.id='org-2';
 assert.throws(()=>run(f),/INVALID_COHORT_MEMBER/);
});
test('G-cohort-10: corrupt case count or grade cannot influence population',()=>{
 const f=fixture();f.snapshot.members[0].view.competencies[0].independentCaseCount=-1;
 assert.throws(()=>run(f),/INVALID_COHORT_COVERAGE/);
 f.snapshot.members[0]=member(0);
 f.snapshot.members[0].view.competencies[0].validatedLevel=5;
 assert.throws(()=>run(f),/INVALID_COHORT_COVERAGE/);
});
test('G-cohort-11: seat allocations are bounded, canonical and not assignments',()=>{
 const f=fixture();
 f.scenarios=[{id:'bad',seats:[{competency:'hiring',count:1}]}];
 assert.throws(()=>run(f),/INVALID_COHORT_CAPACITY/);
 f.scenarios=[{id:'bad',seats:[{competency:'planning',count:13}]}];
 assert.throws(()=>run(f),/INVALID_COHORT_CAPACITY/);
 f.scenarios=[{id:'bad',seats:[{competency:'planning',count:4},
  {competency:'planning',count:4}]}];
 assert.throws(()=>run(f),/INVALID_COHORT_CAPACITY/);
});
test('G-cohort-12: stale or incomplete cohorts cannot return fabricated zeros',()=>{
 const f=fixture();f.snapshot.complete=false;
 assert.throws(()=>run(f),/COHORT_SNAPSHOT_UNAVAILABLE/);
 f.snapshot.complete=true;f.snapshot.asOf='2026-10-27T04:55:00.000Z';
 assert.throws(()=>run(f),/COHORT_SNAPSHOT_UNAVAILABLE/);
});
test('G-cohort-13: output never exposes employee identifiers or individual levels',()=>{
 const x=run(fixture()),text=JSON.stringify(x);
 assert.equal(text.includes('person-'),false);
 assert.equal(text.includes('lead-1'),false);
 assert.equal(text.includes('validatedLevel'),false);
 assert.equal(x.audience,'authorized_organization_aggregate');
});
test('G-cohort-14: scenario and seat order do not affect aggregate projection',()=>{
 const a=fixture(),b=fixture();
 b.scenarios=[...a.scenarios].reverse();
 b.scenarios[0]={...b.scenarios[0],seats:[...b.scenarios[0].seats].reverse()};
 assert.deepEqual(run(a),run(b));
});
test('G-cohort-15: invalid date or forged cohort key is rejected',()=>{
 const f=fixture();f.snapshot.cohortKey='x/<script>';
 assert.throws(()=>run(f),/COHORT_SNAPSHOT_UNAVAILABLE/);
 f.snapshot.cohortKey='team-1';
 assert.throws(()=>run({...f,now:new Date('invalid')}),/INVALID_COHORT_CLOCK/);
});

test('G-cohort-16: guided or automatically validated level 2 is not human-demonstrated coverage',()=>{
 const f=fixture();
 for(let n=0;n<12;n++){
   const c=f.snapshot.members[n].view.competencies.find(x=>x.key==='diagnosis');
   c.validatedLevel=n<6?2:null;
   c.independentCaseCount=n<6?3:0;
 }
 const cell=run(f).baseline.find(c=>c.competency==='diagnosis');
 assert.equal(cell.observedReviewedCoverage,null);
 assert.equal(cell.privacy,'suppressed_small_cell');
});

test('G-cohort-17: inconsistent ledger counts cannot inflate reviewed coverage',()=>{
 const f=fixture(),row=f.snapshot.members[0].view.competencies.find(x=>x.key==='diagnosis');
 row.evidenceCount=4;
 assert.throws(()=>run(f),/INVALID_COHORT_COVERAGE/);
 row.evidenceCount=3;row.independentCaseCount=4;
 assert.throws(()=>run(f),/INVALID_COHORT_COVERAGE/);
});
test('G-cohort-18: duplicate or blank references fail closed',()=>{
 const f=fixture(),row=f.snapshot.members[0].view.competencies.find(x=>x.key==='diagnosis');
 row.sourceRefs=['a','a','c'];
 assert.throws(()=>run(f),/INVALID_COHORT_COVERAGE/);
 row.sourceRefs=['a',' ','c'];
 assert.throws(()=>run(f),/INVALID_COHORT_COVERAGE/);
});
test('G-cohort-19: missing human review timestamp cannot claim independently demonstrated level 3',()=>{
 const f=fixture(),row=f.snapshot.members[0].view.competencies.find(x=>x.key==='diagnosis');
 row.lastReviewedAt=null;
 assert.throws(()=>run(f),/INVALID_COHORT_COVERAGE/);
});
test('G-cohort-20: future review timestamp and wrong competency name fail closed',()=>{
 const f=fixture(),row=f.snapshot.members[0].view.competencies.find(x=>x.key==='diagnosis');
 row.lastReviewedAt='2027-01-01T00:00:00.000Z';
 assert.throws(()=>run(f),/INVALID_COHORT_COVERAGE/);
 row.lastReviewedAt='2026-10-27T04:00:00.000Z';row.name='invented';
 assert.throws(()=>run(f),/INVALID_COHORT_COVERAGE/);
});
test('G-cohort-21: canonical level three requires at least three independent cases',()=>{
 const f=fixture(),row=f.snapshot.members[0].view.competencies.find(x=>x.key==='diagnosis');
 row.independentCaseCount=2;
 assert.throws(()=>run(f),/INVALID_COHORT_COVERAGE/);
});

test('G-cohort-22: forged truthy aggregate authorization is not permission',()=>{
 const f=fixture();
 f.viewer.canReadAggregateLearningCoverage='true';
 assert.throws(()=>run(f),/FORBIDDEN/);
 f.viewer.canReadAggregateLearningCoverage=1;
 assert.throws(()=>run(f),/FORBIDDEN/);
});

test('G-cohort-23: review one microsecond beyond cohort cut-off is rejected',()=>{
 const f=fixture();
 f.snapshot.members[0].view.competencies.find(row=>row.key==='diagnosis').lastReviewedAt=
  '2026-10-27T05:00:00.000001Z';
 assert.throws(()=>run(f),/INVALID_COHORT_COVERAGE/);
});
