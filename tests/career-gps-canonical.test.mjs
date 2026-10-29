import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTs } from './helpers/load-typescript.mjs';
const { proposeCareerGPSFromCanonical } = loadTs('lib/future-modules/career-gps-canonical.ts');
const { COMPETENCIES } = loadTs('lib/competency-matrix.ts');
const keys = Object.keys(COMPETENCIES);
const profile = () => ({
 position_key:'customer_success',version:1,
 weights:Object.fromEntries(keys.map(k=>[k,'high'])),
 expected:Object.fromEntries(keys.map(k=>[k,4])),
});
const view = () => ({
 readAt:'2026-10-28T13:00:00Z',context:{kind:'organization',id:'org_1'},
 competencies:keys.map((key,i)=>({
  key,independentCaseCount:i===0?3:1,evidenceCount:i===0?4:1,
  validatedLevel:i===0?3:2,lastReviewedAt:'2026-10-28T12:00:00Z',
  coverageState:'sufficient',
 })),
});
const request = () => ({organizationId:'org_1',subjectUserId:'user_1',profile:profile(),view:view()});

test('Career GPS consumes reviewed, corroborated levels without inventing low-level proof',()=>{
 const r=proposeCareerGPSFromCanonical(request());assert.equal(r.ok,true);
 const by=Object.fromEntries(r.value.gaps.map(g=>[g.competencyId,g]));
 assert.equal(by[keys[0]].currentVerifiedLevel,3);
 assert.equal(by[keys[0]].gap,1);
 assert.equal(by[keys[1]].currentVerifiedLevel,null);
 assert.equal(by[keys[1]].explanation,'UNKNOWN_EVIDENCE');
 assert.deepEqual(by[keys[0]].learningUnitIds,[]);
 assert.equal(r.value.manualDecisionRequired,true);
 assert.equal(r.value.isHiringRecommendation,false);
});
test('cross-tenant, missing and duplicated cells are rejected',()=>{
 let x=request();x.view.context.id='org_2';
 assert.deepEqual(proposeCareerGPSFromCanonical(x),{ok:false,reason:'TENANT_MISMATCH'});
 x=request();x.view.competencies[1].key=x.view.competencies[0].key;
 assert.deepEqual(proposeCareerGPSFromCanonical(x),{ok:false,reason:'INVALID_INPUT'});
 x=request();x.view.competencies.pop();
 assert.deepEqual(proposeCareerGPSFromCanonical(x),{ok:false,reason:'INVALID_INPUT'});
});
test('review timestamp and profile levels are checked',()=>{
 let x=request();x.view.competencies[0].lastReviewedAt='2026-10-29T13:00:00Z';
 assert.deepEqual(proposeCareerGPSFromCanonical(x),{ok:false,reason:'INVALID_TIME'});
 x=request();x.profile.expected[keys[0]]=99;
 assert.deepEqual(proposeCareerGPSFromCanonical(x),{ok:false,reason:'INVALID_LEVEL'});
});
