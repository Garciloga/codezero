import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {COMPETENCIES} from '../lib/competency-matrix.ts';
import {proposeGrowthPlan90} from '../lib/growth-suite/growth-plan-90.ts';
import {growthSuiteModules,SUITE_IDS} from '../lib/growth-suite/catalog.ts';
import {trainingCampaigns} from '../lib/growth-suite/training-campaigns.ts';
const file=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const org='123e4567-e89b-42d3-a456-426614174000';
const context={organizationId:org,role:'owner',academy:true,conversations:true,onboarding:true,impact:true,mobility:true,courses:true,portfolio:true};
const skill=(key,level,count,expected=3)=>({key,name:COMPETENCIES[key],level,count,expected,weight:key==='planning'?'high':'medium'});
const a=(id,course,status,read,total,date='2026-11-30T12:00:00Z')=>({id,course_id:course,course_title:'Atención al cliente',due_at:date,status,read,total});
const course='123e4567-e89b-42d3-a456-426614174005';
test('ten distinct scoped modules in each of the four locales',()=>{
 for(const locale of ['es','en','pt','fr']){
  const rows=growthSuiteModules(context,locale);
  assert.equal(rows.length,10);
  assert.deepEqual(rows.map(r=>r.id),SUITE_IDS);
  assert.deepEqual(rows.map(r=>r.status),Array(10).fill('available'));
  assert.ok(rows.every(r=>r.name.length>=7&&r.disclosure.length>=25&&r.href?.startsWith('/')));
 }
});
test('role and organization boundaries: user never receives owner-only links',()=>{
 const learner=growthSuiteModules({...context,role:'learner'});
 for(const k of ['learning-roi','training-campaigns','onboarding']){
  assert.notEqual(learner.find(r=>r.id===k).href,'/teams/'+org+'/'+k);
 }
 const external=growthSuiteModules({...context,organizationId:'//evil.test',role:'owner'});
 assert.ok(external.every(r=>!r.href?.includes('evil.test')));
 assert.equal(external.find(r=>r.id==='academy').status,'restricted');
 assert.equal(external.find(r=>r.id==='career-mobility').status,'restricted');
});
test('feature flags never link to disabled workflows',()=>{
 const flags=growthSuiteModules({...context,conversations:false,courses:false,mobility:false});
 for(const k of ['conversations','training-campaigns','career-mobility'])assert.equal(flags.find(x=>x.id===k).status,'inactive');
 assert.equal(flags.find(x=>x.id==='growth-plan').status,'available');
});
test('GrowthPlan uses verified evidence and never calls absent levels zero',()=>{
 const s=[skill('communication',2,5),skill('planning',0,1),skill('technical',3,3,3)];
 const p=proposeGrowthPlan90(s,new Date('2026-10-31T06:00:00Z'),true);
 assert.equal(p.status,'measured');assert.equal(p.observedSkills,2);assert.equal(p.evidenceMissing,1);
 assert.equal(p.focus[0].key,'communication');assert.equal(p.focus[0].observed,2);
 assert.deepEqual(p.checkpoints.map(x=>x.day),[30,60,90]);
 assert.deepEqual(p.checkpoints.map(x=>x.date),['2026-11-30','2026-12-30','2027-01-29']);
 const missing=proposeGrowthPlan90([skill('planning',0,1)],new Date('2026-10-31T06:00:00Z'),true);
 assert.equal(missing.status,'collect-evidence');assert.equal(missing.focus[0].observed,null);
 const noProfile=proposeGrowthPlan90(s,new Date('2026-10-31T06:00:00Z'),false);
 assert.equal(noProfile.status,'without-role-profile');
});
test('GrowthPlan rejects malformed future metrics, duplicate competencies and invalid timestamps',()=>{
 assert.throws(()=>proposeGrowthPlan90([skill('communication',2,4),skill('communication',2,4)]),/INVALID_GROWTH_INPUT/);
 assert.throws(()=>proposeGrowthPlan90([skill('communication',7,4)]),/INVALID_GROWTH_INPUT/);
 assert.throws(()=>proposeGrowthPlan90([skill('planning',2,-1)]),/INVALID_GROWTH_INPUT/);
 assert.throws(()=>proposeGrowthPlan90([],new Date('not-a-date')),/INVALID_GROWTH_INPUT|Invalid time value/);
});
test('training campaigns group assignments by course and target month without person data',()=>{
 const rows=trainingCampaigns([
 a('123e4567-e89b-42d3-a456-426614174001',course,'done',12,12),
 a('123e4567-e89b-42d3-a456-426614174002',course,'in_progress',4,12),
 a('123e4567-e89b-42d3-a456-426614174003',course,'overdue',1,12,'2026-10-30T12:00:00Z'),
 ]);
 assert.equal(rows.length,2);assert.equal(rows[1].assigned,2);assert.equal(rows[1].completed,1);
 assert.equal(rows[1].lessonsRead,16);assert.equal(rows[1].lessonsTotal,24);
 assert.equal(rows[0].overdue,1);
 assert.ok(!JSON.stringify(rows).includes('user_id'));
});
test('campaigns fail closed on duplicate assignments or inconsistent totals',()=>{
 const row=a('123e4567-e89b-42d3-a456-426614174001',course,'done',12,12);
 assert.throws(()=>trainingCampaigns([row,row]),/INVALID_CAMPAIGNS/);
 assert.throws(()=>trainingCampaigns([{...row,read:13}]),/INVALID_CAMPAIGNS/);
 assert.throws(()=>trainingCampaigns([{...row,course_id:'injected'}]),/INVALID_CAMPAIGNS/);
 assert.deepEqual(trainingCampaigns([]),[]);
});
test('pages use authorization and existing flows; new one-on-one drafts never persist private data',()=>{
 const suite=file('app/suite-desarrollo/page.tsx'),plan=file('app/plan-90/page.tsx'),campaign=file('app/teams/[organizationId]/training-campaigns/page.tsx'),project=file('app/project-proof/page.tsx'),one=file('app/one-on-one/draft.tsx');
 for(const page of [suite,plan,project,campaign])assert.match(page,/accountNavigation\(\)/);
 assert.match(plan,/trainingPerson\(a\.user\.id,org\)/);
 assert.match(campaign,/courseAssignmentContext\(org\)/);
 assert.match(project,/personalPortfolioData\(user\.user\.id\)/);
 assert.match(one,/navigator\.clipboard\.writeText/);
 assert.doesNotMatch(one,/fetch\(|localStorage|sessionStorage|indexedDB|\.insert\(|\.update\(/);
 assert.doesNotMatch(project,/\.publish\(|\.insert\(|\.update\(/);
});
