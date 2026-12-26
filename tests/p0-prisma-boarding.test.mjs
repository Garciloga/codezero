import test from 'node:test';
import assert from 'node:assert/strict';
import {assessP0Boarding,BOARDING_DELIVERABLES} from '../lib/detroid/p0-integration-gates.ts';
import {livePersonalAccess,personalChapterEntitled} from '../lib/detroid/personal-entitlement.ts';
import {personalStarterDashboard} from '../lib/detroid/starter-dashboard.ts';
import {FIRST_CHAPTER} from '../lib/detroid/campaign.ts';
import {journey} from '../lib/detroid/retrospective.ts';
const sha='a'.repeat(40),identity={id:'u',active:true,plan:'starter',role:'learner'};
const attempt={ownerId:'u',organizationId:null,scenarioId:FIRST_CHAPTER.id,scenarioVersion:1};
const records=()=>BOARDING_DELIVERABLES.map(deliverable=>({deliverable,revision:sha,complete:true,reference:'docs/releases/p0-prisma-mobile-support-20261028/PLAN.md'}));
test('boarding can accept complete development with all formal validation absent, without certification or production approval',()=>{
 const result=assessP0Boarding(sha,records());
 assert.equal(result.readyForBoarding,true);assert.equal(result.certification.readyForReview,false);
 assert.equal(result.certification.passed,0);assert.equal(result.productionApproved,false);
});
test('missing code, duplicate and stale attestations cannot become a boarding candidate',()=>{
 for(const rows of [records().filter(r=>r.deliverable!=='code'),[...records(),records()[0]],records().map(r=>({...r,revision:'b'.repeat(40)})),records().map(r=>r.deliverable==='code'?{...r,complete:false}:r)])assert.equal(assessP0Boarding(sha,rows).readyForBoarding,false);
});
test('Starter only receives the exact first chapter, regardless of forged plan or version',()=>{
 assert.equal(personalChapterEntitled(identity,FIRST_CHAPTER.id,1),true);
 for(const plan of ['starter','pro','enterprise'])assert.equal(personalChapterEntitled({...identity,plan},'detroid-ch02-discovery',1),false);
 assert.equal(personalChapterEntitled(identity,FIRST_CHAPTER.id,2),false);
 assert.equal(personalChapterEntitled({...identity,plan:'free'},FIRST_CHAPTER.id,1),false);
});
test('live access rejects revoked sessions, changed identities, revoked plans and corporate contexts on the next call',async()=>{
 let current=identity;const access=livePersonalAccess(async()=>current),actor={id:'u',active:true};
 assert.equal((await access(actor,attempt)).decide,true);
 for(const revoked of [null,{...identity,active:false},{...identity,id:'other'},{...identity,plan:'free'}]){current=revoked;assert.deepEqual(await access(actor,attempt),{read:false,decide:false,configure:false});}
 current=identity;assert.equal((await access(actor,{...attempt,organizationId:'org'})).read,false);
});
test('dashboard uses real journey, never treats a decision or completion as a reviewed competence',()=>{
 const path={id:'a',revision:0,company:'Empresa ficticia',...journey(FIRST_CHAPTER,[])};
 const view=personalStarterDashboard(path,null);
 assert.equal(view.evidence.completedStages,0);assert.equal(view.evidence.totalStages,1);
 assert.equal(view.evidence.reviewedDecisions,0);assert.deepEqual(view.evidence.strengths,[]);
 assert.equal(view.hiddenChapterCount,23);
 assert.throws(()=>personalStarterDashboard({...path,scenario:'locked'},null),/NOT_FOUND/);
 assert.throws(()=>personalStarterDashboard(path,{id:'other',revision:0,receipt:null}),/REVISION_CONFLICT/);
});
