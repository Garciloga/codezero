import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {COMPETENCIES} from '../lib/competency-matrix.ts';
import {eligibleDevelopmentOffers,selectedDevelopmentGoals} from '../lib/growth-suite/development-offers.ts';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const level=(key,level,count,expected)=>({key,level,count,expected});
const activity=(id,key,kind='deliverable')=>({id,content_key:'case-'+key,kind,competencies:[key],title:'Práctica '+key});
const profile={position_key:'customer_success',version:1,expected:Object.fromEntries(Object.keys(COMPETENCIES).map(k=>[k,3])),weights:Object.fromEntries(Object.keys(COMPETENCIES).map(k=>[k,'medium']))};
test('development goals require 3 reviewed evidence and an actual deliverable of the same skill',()=>{
 const rows=eligibleDevelopmentOffers([
  level('communication',2,3,3),level('data',2,1,3),level('planning',0,8,3),
  level('negotiation',4,10,3)
 ],[activity(1,'communication'),activity(2,'data'),activity(3,'planning'),activity(4,'negotiation')],profile);
 assert.deepEqual(rows.map(x=>x.key),['communication']);
 assert.equal(rows[0].baseline,2);assert.equal(rows[0].target,3);
 assert.equal(rows[0].activity,'case-communication');
});
test('no profile, no activity or unmeasured profile cannot yield a proposal',()=>{
 assert.deepEqual(eligibleDevelopmentOffers([level('communication',2,5,3)],[],profile),[]);
 assert.deepEqual(eligibleDevelopmentOffers([level('communication',2,5,3)],[activity(1,'communication')],null),[]);
 assert.deepEqual(eligibleDevelopmentOffers([level('communication',2,5,3)],[activity(1,'communication','exercise')],profile),[]);
});
test('selected goals derive all trusted fields on server and reject duplicates or arbitrary keys',()=>{
 const offers=eligibleDevelopmentOffers([level('communication',2,3,3),level('planning',1,5,3)],
 [activity(1,'communication'),activity(2,'planning')],profile);
 assert.equal(selectedDevelopmentGoals(offers,['communication'])?.[0].baseline,2);
 assert.equal(selectedDevelopmentGoals(offers,['planning'])?.[0].target,3);
 assert.equal(selectedDevelopmentGoals(offers,['planning','planning']),null);
 assert.equal(selectedDevelopmentGoals(offers,['__proto__']),null);
 assert.equal(selectedDevelopmentGoals(offers,[]),null);
 assert.equal(selectedDevelopmentGoals(offers,['planning','communication','data','technical']),null);
});
test('employee accepts/comments only existing own RLS-scoped plan and concurrency revision',()=>{
 const route=read('app/api/growth-plan/route.ts');
 assert.match(route,/trustedWorkspaceMutation\(req/);
 assert.match(route,/workspaceUser\(\)/);
 assert.match(route,/consumeRateLimit/);
 assert.match(route,/boundedForm\(req,12000\)/);
 assert.match(route,/selectedDevelopmentGoals\(offers,selected\)/);
 assert.match(route,/readTrainingPerson\(session,subject,org\)/);
 assert.match(route,/propose_learning_development_plan/);
 assert.match(route,/confirm_assign/);
 assert.match(route,/respond_learning_development_plan/);
 assert.match(route,/eq\('organization_id',org\)\.eq\('user_id',session\.user\.id\)/);
 assert.match(route,/data\.revision!==revision/);
 assert.doesNotMatch(route,/form\.get\('p_actor'\)|form\.get\('baseline'\)/);
});
test('company and learner screens keep explicit consent and restrict data to permitted scopes',()=>{
 const staff=read('app/teams/[organizationId]/growth-plan/page.tsx');
 const employee=read('app/plan-90/saved-plans.tsx');
 assert.match(staff,/trainingPlanContext\(org\)/);
 assert.match(staff,/readTrainingPerson\(session,target,org\)/);
 assert.match(staff,/name="goal"/);
 assert.match(employee,/eq\('organization_id',org\)\.eq\('user_id',userId\)/);
 assert.match(employee,/name="action" value="accept"/);
 assert.match(employee,/name="action" value="comment"/);
 assert.doesNotMatch(staff,/\.insert\(|\.update\(/);
});

test('one-on-one persists consented 180-degree feedback through existing workflow',()=>{
 const page=read('app/one-on-one/page.tsx');
 assert.ok(page.includes('action="/api/teams/feedback"'));
 assert.ok(page.includes('name="kind" value="180"'));
 assert.ok(page.includes('name="focus"'));
 assert.ok(page.includes('/plan-90?organization_id='));
});
test('corporate ProjectProof scopes all project runs to visible authorized people',()=>{
 const page=read('app/teams/[organizationId]/project-proof/page.tsx');
 assert.ok(page.includes("organizationView(org,['owner','admin','manager','supervisor'])"));
 assert.ok(page.includes(".eq('organization_id',org).in('learner_id',ids)"));
 assert.ok(page.includes('visible.has(x.learner_id)'));
 assert.ok(page.includes('final_evidence_id'));
 assert.doesNotMatch(page,/\.insert\(|\.update\(|publish\(/);
});
