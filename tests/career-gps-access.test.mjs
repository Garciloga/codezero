import test from 'node:test';
import assert from 'node:assert/strict';
import {loadTs} from './helpers/load-typescript.mjs';

const {accessibleCareerActivities}=loadTs('lib/future-modules/career-gps-access.ts');
const activities=[
 {key:'common-communication',title:'Comunicación',route:'common',competencies:['communication']},
 {key:'cs-project-adoption',title:'Práctica CS',route:'customer_success',competencies:['data']},
 {key:'grc-case-1',title:'Práctica GRC',route:'grc',competencies:['planning']},
 {key:'unknown-draft',title:'Inédito',route:'unknown',competencies:['planning']},
];
const access=(override={})=>({
 organizationId:'org_1',hasPaidTrainingEntitlement:false,positionLockOn:false,
 publishedRouteKeys:['customer_success','grc'],...override,
});
test('unpaid users only see common training links, never paid or unpublished activities',()=>{
 const out=accessibleCareerActivities(activities,access());
 assert.deepEqual(out.map(x=>x.key),['common-communication']);
 assert.equal(out[0].href,'/role-training?route=customer_success&activity=common-communication&organization_id=org_1');
});
test('entitled users see published routes with encoded internal links only',()=>{
 const out=accessibleCareerActivities(activities,access({organizationId:null,hasPaidTrainingEntitlement:true}));
 assert.deepEqual(out.map(x=>x.key),['common-communication','cs-project-adoption','grc-case-1']);
 assert.equal(out[2].href,'/role-training?route=grc&activity=grc-case-1');
 assert.ok(out.every(x=>x.href.startsWith('/role-training?')));
});
test('position-lock suppresses all legacy navigation hints even when subscribed',()=>{
 assert.deepEqual(accessibleCareerActivities(activities,access({positionLockOn:true,hasPaidTrainingEntitlement:true})),[]);
});
test('unknown courses, duplicate source keys, and malformed configuration are rejected',()=>{
 assert.throws(()=>accessibleCareerActivities([{...activities[0]},activities[0]],access()),/INVALID_CAREER_ACTIVITY/);
 assert.throws(()=>accessibleCareerActivities(activities,access({publishedRouteKeys:['grc','grc']})),/INVALID_CAREER_ACCESS/);
 assert.throws(()=>accessibleCareerActivities(activities,access({organizationId:'org with spaces'})),/INVALID_CAREER_ACCESS/);
 assert.throws(()=>accessibleCareerActivities([{...activities[0],key:'https://evil.test'}],access()),/INVALID_CAREER_ACTIVITY/);
});
