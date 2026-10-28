import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTs } from './helpers/load-typescript.mjs';

const { prepareSkillProof } = loadTs('lib/future-modules/skillproof.ts');
const { proposeCareerGaps } = loadTs('lib/future-modules/career-gps.ts');
const { aggregateLearningImpact } = loadTs('lib/future-modules/learning-impact.ts');
const { previewStaffImport } = loadTs('lib/future-modules/bulk-import.ts');
const at = '2026-10-22T12:00:00Z';
const evidence = (id, changes={}) => ({evidenceId:id,organizationId:'org_1',subjectUserId:'user_1',competencyId:'skill_1',createdAt:'2026-10-20T00:00:00Z',verifiedAt:'2026-10-21T00:00:00Z',verifiedByUserId:'reviewer_9',status:'verified',revision:1,...changes});
const proof = (items=[evidence('ev_1'),evidence('ev_2')])=>({organizationId:'org_1',subjectUserId:'user_1',competencyId:'skill_1',reviewedAt:at,evidence:items});
const fail = (result, reason) => { assert.equal(result.ok,false);assert.equal(result.reason,reason); };

test('SkillProof returns a human-review candidate, never a credential',()=>{
  const outcome=prepareSkillProof(proof()); assert.equal(outcome.ok,true);
  assert.deepEqual(outcome.value.evidenceIds,['ev_1','ev_2']);
  assert.equal(outcome.value.requiresHumanApproval,true);
  assert.equal('credential' in outcome.value,false);
});
test('SkillProof blocks organization crossing, user/competency crossing and duplicates',()=>{
  fail(prepareSkillProof(proof([evidence('e_1'),evidence('e_2',{organizationId:'org_2'})])),'TENANT_MISMATCH');
  fail(prepareSkillProof(proof([evidence('e_1'),evidence('e_2',{subjectUserId:'user_2'})])),'SUBJECT_MISMATCH');
  fail(prepareSkillProof(proof([evidence('e_1'),evidence('e_2',{competencyId:'skill_2'})])),'SUBJECT_MISMATCH');
  fail(prepareSkillProof(proof([evidence('e_1'),evidence('e_1')])),'DUPLICATE_ID');
});
test('SkillProof blocks revoked, draft, stale/unreviewed and self-signed evidence',()=>{
  for(const status of ['revoked','rejected','pending'])
    fail(prepareSkillProof(proof([evidence('e_1'),evidence('e_2',{status})])),'UNVERIFIED_EVIDENCE');
  fail(prepareSkillProof(proof([evidence('e_1'),evidence('e_2',{verifiedAt:null})])),'UNVERIFIED_EVIDENCE');
  fail(prepareSkillProof(proof([evidence('e_1'),evidence('e_2',{verifiedByUserId:'user_1'})])),'INVALID_REVIEWER');
  fail(prepareSkillProof(proof([evidence('e_1'),evidence('e_2',{verifiedAt:'2026-10-23T00:00:00Z'})])),'INVALID_TIME');
});
test('SkillProof blocks impossible dates and too few evidence items',()=>{
  fail(prepareSkillProof(proof([evidence('e_1')])),'INSUFFICIENT_EVIDENCE');
  fail(prepareSkillProof(proof([evidence('e_1'),evidence('e_2',{createdAt:'2026-02-30T00:00:00Z'})])),'INVALID_TIME');
});
const career = (changes={}) => ({organizationId:'org_1',subjectUserId:'user_1',targetPositionId:'customer_success',skills:[
  {competencyId:'leadership',targetLevel:4,weight:3,learningUnitIds:['u_1']},
  {competencyId:'communication',targetLevel:3,weight:2,learningUnitIds:['u_2']},
  {competencyId:'planning',targetLevel:2,weight:1,learningUnitIds:[]}],
observations:[{organizationId:'org_1',subjectUserId:'user_1',competencyId:'leadership',verifiedLevel:2,verifiedEvidenceCount:4,reviewerConfirmed:true},
{organizationId:'org_1',subjectUserId:'user_1',competencyId:'communication',verifiedLevel:3,verifiedEvidenceCount:2,reviewerConfirmed:true}],...changes});
test('Career GPS keeps weak evidence unknown rather than turning it into 0',()=>{
 const result=proposeCareerGaps(career());assert.equal(result.ok,true);
 const by=Object.fromEntries(result.value.gaps.map(x=>[x.competencyId,x]));
 assert.equal(by.communication.currentVerifiedLevel,null);
 assert.equal(by.communication.explanation,'UNKNOWN_EVIDENCE');
 assert.equal(by.leadership.gap,2);
 assert.equal(by.planning.gap,null);
 assert.equal(result.value.isHiringRecommendation,false);
 assert.equal(result.value.manualDecisionRequired,true);
});
test('Career GPS handles targets met and restricts out-of-range or duplicate skills',()=>{
 const r=proposeCareerGaps(career({skills:[{competencyId:'leadership',targetLevel:2,weight:3,learningUnitIds:['u_1']}] }));
 assert.equal(r.ok,true);assert.equal(r.value.gaps[0].explanation,'TARGET_MET');
 fail(proposeCareerGaps(career({skills:[{competencyId:'leadership',targetLevel:5,weight:3,learningUnitIds:[]}]})),'INVALID_LEVEL');
 fail(proposeCareerGaps(career({skills:[...career().skills,career().skills[0]]})),'DUPLICATE_ID');
});
test('Career GPS rejects observations from other organizations and users',()=>{
 fail(proposeCareerGaps(career({observations:[{...career().observations[0],organizationId:'org_2'}]})),'TENANT_MISMATCH');
 fail(proposeCareerGaps(career({observations:[{...career().observations[0],subjectUserId:'user_2'}]})),'SUBJECT_MISMATCH');
 fail(proposeCareerGaps(career({observations:[...career().observations,career().observations[0]]})),'DUPLICATE_ID');
});
const impact = (n=5) => ({organizationId:'org_1',cohortId:'team_1',observations:Array.from({length:n},(_,i)=>({organizationId:'org_1',cohortId:'team_1',userId:`user_${i}`,baselineScore:50,followupScore:70,baselineVerified:true,followupVerified:true}))});
test('Learning impact computes paired *percentage points*, not invented financial ROI',()=>{
 const r=aggregateLearningImpact(impact());assert.equal(r.ok,true);
 assert.equal(r.value.baselineMean,50);assert.equal(r.value.followupMean,70);
 assert.equal(r.value.differencePercentagePoints,20);assert.equal(r.value.isFinancialROI,false);
 assert.equal('userIds' in r.value,false);assert.equal(r.value.pairedParticipants,5);
});
test('Learning impact suppresses groups under k=5 including unverified pairs',()=>{
 fail(aggregateLearningImpact(impact(4)),'SUPPRESSED_SMALL_GROUP');
 let d=impact();d.observations[0].followupVerified=false;
 fail(aggregateLearningImpact(d),'SUPPRESSED_SMALL_GROUP');
 d=impact();d.observations[0].baselineScore=null;
 fail(aggregateLearningImpact(d),'SUPPRESSED_SMALL_GROUP');
});
test('Learning impact rejects cross-tenant aggregation, duplicates and bad scores',()=>{
 let d=impact();d.observations[0].organizationId='org_2';fail(aggregateLearningImpact(d),'TENANT_MISMATCH');
 d=impact();d.observations[0].cohortId='team_2';fail(aggregateLearningImpact(d),'INVALID_COHORT');
 d=impact();d.observations[0].userId=d.observations[1].userId;fail(aggregateLearningImpact(d),'DUPLICATE_ID');
 d=impact();d.observations[0].baselineScore=101;fail(aggregateLearningImpact(d),'INVALID_INPUT');
 d=impact();d.observations[0].baselineScore=Number.NaN;fail(aggregateLearningImpact(d),'INVALID_INPUT');
});
const row=(i,overrides={})=>({externalEmployeeId:`staff_${i}`,email:`worker${i}@example.com`,teamCode:'TEAM_A',positionKey:'customer_success',...overrides});
test('Bulk import previews normalized staff and can never write or invite',()=>{
 const result=previewStaffImport({organizationId:'org_1',rows:[row(1,{email:'  Worker1@Example.Com  '}),row(2)]});
 assert.equal(result.ok,true);assert.equal(result.value.accepted.length,2);
 assert.equal(result.value.accepted[0].email,'worker1@example.com');
 assert.equal(result.value.writeEnabled,false);assert.equal(result.value.requiresAdminApproval,true);
});
test('Bulk import rejects CSV formula injection, missing fields, duplicates and invalid emails',()=>{
 const result=previewStaffImport({organizationId:'org_1',rows:[row(1),row(2,{email:'WORKER1@example.com'}),row(3,{teamCode:'=1+1'}),row(4,{positionKey:'bad\nvalue'}),row(5,{email:'invalid'}),row(6,{externalEmployeeId:''})]});
 assert.equal(result.ok,true);assert.equal(result.value.accepted.length,1);
 assert.ok(result.value.errors.some(x=>x.index===1 && x.code==='DUPLICATE'));
 assert.ok(result.value.errors.some(x=>x.index===2 && x.code==='FORMULA_RISK'));
 assert.ok(result.value.errors.some(x=>x.index===3 && x.code==='FORMULA_RISK'));
 assert.ok(result.value.errors.some(x=>x.index===4 && x.code==='INVALID'));
 assert.ok(result.value.errors.some(x=>x.index===5 && x.code==='MISSING'));
});
test('Bulk import rejects missing organization or empty/out-of-bounds batches',()=>{
 fail(previewStaffImport({organizationId:'',rows:[row(1)]}),'INVALID_INPUT');
 fail(previewStaffImport({organizationId:'org_1',rows:[]}),'INVALID_INPUT');
 fail(previewStaffImport({organizationId:'org_1',rows:Array.from({length:5001},(_,i)=>row(i))}),'INVALID_INPUT');
});
