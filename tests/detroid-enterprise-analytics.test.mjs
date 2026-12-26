import test from 'node:test';
import assert from 'node:assert/strict';
import {corporateAnalyticsProjection, disclosureSafeRate, previousCohortMonth, hypotheticalParticipation, corporateAnalyticsService} from '../lib/detroid/enterprise/analytics.ts';
function fixture(month='2026-09',org='org-a'){
 const members=Array.from({length:20},(_,i)=>'user_'+(i+1));
 const mkAssign=(offset)=>({organizationId:org,teamId:'team-a',assignmentId:'assignment_'+offset,scenarioId:'case',scenarioVersion:1,
 scenarioHash:'f'.repeat(64),revision:2,status:offset===0?'closed':'active',
 seats:members.slice(offset,offset+10).map(u=>({userId:u,fictionalActorId:'role_'+u})),
 decisions:members.slice(offset,offset+6).map((u,i)=>({userId:u,command:{requestId:'d_'+offset+'_'+i,node:'start',choice:'one',reason:'synthetic',confidence:80,assistance:'independent'}})),
 audit:[{sequence:1,actorId:'admin',action:'create',at:month+'-02T08:00:00.000Z',requestId:'cr',scenarioVersion:1}]
 });
 const assignments=[mkAssign(0),mkAssign(10)];
 const evaluations=[{organizationId:org,teamId:'team-a',assignmentId:'assignment_0',revision:1,requests:{},audit:[],
 submissions:members.slice(0,4).map(u=>({participantId:u,status:'reviewed',review:{outcome:'reviewed',reviewerId:'admin'}}))}];
 const trainingAssignments=members.slice(0,12).map((userId,i)=>({userId,activityKey:'common-communication',completed:i<6}));
 return {organizationId:org,cohortMonth:month,sealedAt:'2026-11-01T00:00:00.000Z',activeMemberIds:members,assignments,evaluations,trainingAssignments};
}
const projection=(current,previous=fixture('2026-08'),month='2026-09')=>corporateAnalyticsProjection(current,previous,'org-a',month,'2026-11-20T00:00:00.000Z');
test('fixed cohort reports five rounded rates and trend, no identifying material',()=>{
 const result=projection(fixture());
 assert.equal(result.metrics.decisionParticipation.percent,60);
 assert.equal(result.metrics.trainingCoverage.percent,60);
 assert.equal(result.metrics.trainingCompletion.percent,50);
 assert.equal(result.metrics.humanReview.status,'suppressed');
 assert.equal(result.metrics.scenarioCompletion.percent,50);
 assert.equal(result.trends.decisionParticipation,'flat');
 for(const secret of ['user_1','assignment_0','role_user_1','common-communication','denominator','numerator'])assert.ok(!JSON.stringify(result).includes(secret));
 assert.deepEqual(result.privacy,{threshold:5,percentageGranularity:10,breakdowns:'disabled'});
});
test('small numerator and small complement suppressed; zero and total also suppressed',()=>{
 for(const [a,b] of [[1,20],[19,20],[0,20],[20,20],[4,100],[95,100],[5,9]])assert.deepEqual(disclosureSafeRate(a,b),{percent:null,status:'suppressed'});
 assert.equal(disclosureSafeRate(5,10).percent,50);
});
test('cross-tenant assignment and evaluation fail closed',()=>{
 const a=fixture();a.assignments[0].organizationId='org-b';assert.throws(()=>projection(a),/ANALYTICS_SOURCE_INVALID/);
 const b=fixture();b.evaluations[0].organizationId='org-b';assert.throws(()=>projection(b),/ANALYTICS_SOURCE_INVALID/);
});
test('duplicate people, duplicated assignments or training observations fail closed',()=>{
 const a=fixture();a.activeMemberIds.push('user_1');assert.throws(()=>projection(a),/ANALYTICS_SOURCE_INVALID/);
 const b=fixture();b.assignments.push(structuredClone(b.assignments[0]));assert.throws(()=>projection(b),/ANALYTICS_SOURCE_INVALID/);
 const c=fixture();c.trainingAssignments.push(structuredClone(c.trainingAssignments[0]));assert.throws(()=>projection(c),/ANALYTICS_SOURCE_INVALID/);
});
test('unrecognized team participant or forged contributor fail closed',()=>{
 const a=fixture();a.assignments[0].seats[0].userId='cross_org_user';assert.throws(()=>projection(a),/ANALYTICS_SOURCE_INVALID/);
 const b=fixture();b.assignments[0].decisions[0].userId='cross_org_user';assert.throws(()=>projection(b),/ANALYTICS_SOURCE_INVALID/);
});
test('only sealed, complete and correctly labeled cohorts are accepted',()=>{
 const a=fixture();a.sealedAt='2026-09-18T00:00:00.000Z';assert.throws(()=>projection(a),/ANALYTICS_SOURCE_INVALID/);
 const b=fixture();b.cohortMonth='2026-10';assert.throws(()=>projection(b),/ANALYTICS_SOURCE_INVALID/);
 const c=fixture();c.assignments[0].audit[0].at='2026-01-01T00:00:00Z';assert.throws(()=>projection(c),/ANALYTICS_SOURCE_INVALID/);
});
test('cannot query current or future monthly cohorts or arbitrary date ranges',()=>{
 assert.throws(()=>corporateAnalyticsProjection(fixture(),fixture('2026-08'),'org-a','2026-09','2026-09-15T00:00:00.000Z'),/ANALYTICS_PERIOD_NOT_SEALED|ANALYTICS_SOURCE_INVALID/);
 assert.throws(()=>previousCohortMonth('2026-09-12'),/INVALID_ANALYTICS_MONTH/);
 assert.equal(previousCohortMonth('2026-01'),'2025-12');
});
test('missing small prior cohort suppresses trends even when current metric is safe',()=>{
 const before=fixture('2026-08');before.trainingAssignments=before.trainingAssignments.slice(0,2);
 const report=projection(fixture(),before);
 assert.equal(report.metrics.trainingCoverage.percent,60);
 assert.equal(report.trends.trainingCoverage,'suppressed');
});
test('trend reports direction only, based on released coarse percentages',()=>{
 const before=fixture('2026-08');before.assignments[0].decisions=before.assignments[0].decisions.slice(0,5);
 before.assignments[1].decisions=before.assignments[1].decisions.slice(0,5);
 const result=projection(fixture(),before);
 assert.equal(result.trends.decisionParticipation,'up');
 assert.ok(!Object.keys(result.trends).includes('deltaCount'));
});
test('hypothetical outcomes are explicitly labeled and cannot unmask suppressed cohorts',()=>{
 assert.equal(hypotheticalParticipation({percent:60,status:'released'},15).percent,75);
 assert.equal(hypotheticalParticipation({percent:null,status:'suppressed'},20),null);
 assert.equal(hypotheticalParticipation({percent:60,status:'released'},1),null);
});
test('service denies unauthorised organization before reading sensitive facts',async()=>{
 let queries=0;const source={async getSealedCohort(){queries++;return fixture();}};
 const access={async loadAccessSnapshot(){return null;}};
 const service=corporateAnalyticsService({access,source,clock:()=> '2026-11-20T00:00:00.000Z'});
 await assert.rejects(service.report('guest','org-a','2026-09'),/NOT_FOUND/);assert.equal(queries,0);
});
test('service rechecks access after loading; lost permissions block delivery',async()=>{
 let calls=0;const access={async loadAccessSnapshot(id,org){calls++;return {
 organization:{id:org,active:true},membership:{organizationId:org,userId:id,active:calls===1,role:'owner'},profile:{id,status:'active'},laboratoryGrants:[]};}};
 const source={async getSealedCohort(org,month){return fixture(month,org);}};
 const service=corporateAnalyticsService({access,source,clock:()=> '2026-11-20T00:00:00.000Z'});
 await assert.rejects(service.report('owner','org-a','2026-09'),/NOT_FOUND/);assert.equal(calls,2);
});
test('service returns only rounded report to authorized owner',async()=>{
 const access={async loadAccessSnapshot(id,org){return {organization:{id:org,active:true},membership:{organizationId:org,userId:id,active:true,role:'owner'},profile:{id,status:'active'},laboratoryGrants:[]};}};
 const source={async getSealedCohort(org,month){return fixture(month,org);}};
 const r=await corporateAnalyticsService({access,source,clock:()=> '2026-11-20T00:00:00.000Z'}).report('owner','org-a','2026-09');
 assert.equal(r.cohortMonth,'2026-09');assert.equal(r.metrics.decisionParticipation.percent,60);
});
