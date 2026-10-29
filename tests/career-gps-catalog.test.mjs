import test from 'node:test';
import assert from 'node:assert/strict';
import {careerGPSLearningSuggestions} from '../lib/future-modules/career-gps-catalog.ts';
const catalog=(over={})=>({organizationId:'org_1',assertCurrent(m,c){if(m!=='m1'||c!=='c1')throw Error('CATALOG_CHANGED');},resolve(k){return k==='published_1'?{kind:'formative_context',isEvidence:false,matrixRevision:'m1',catalogRevision:'c1',activityKey:k,competencyKeys:['planning']}:null;},...over});
const input=(over={})=>({organizationId:'org_1',matrixRevision:'m1',catalogRevision:'c1',candidateActivityKeys:['published_1','unpublished'],catalog:catalog(),draft:{targetPositionId:'manager',manualDecisionRequired:true,isHiringRecommendation:false,gaps:[{competencyId:'planning',gap:2},{competencyId:'communication',gap:null},{competencyId:'data',gap:0}]},...over});
test('only published matching learning activities are suggested; no credentials',()=>{
 const out=careerGPSLearningSuggestions(input());
 assert.deepEqual(out[0].activities,['published_1']);assert.deepEqual(out[1].activities,[]);
 assert.deepEqual(out[2].activities,[]);assert.equal(out[1].evidenceUnknown,true);
 assert.ok(out.every(x=>x.isEvidence===false));
});
test('tenant and stale catalog fail closed',()=>{
 assert.throws(()=>careerGPSLearningSuggestions(input({organizationId:'org_2'})),/CAREER_CATALOG_INVALID/);
 assert.throws(()=>careerGPSLearningSuggestions(input({catalogRevision:'changed'})),/CATALOG_CHANGED/);
});
test('corrupt catalog and duplicate identifiers rejected',()=>{
 assert.throws(()=>careerGPSLearningSuggestions(input({candidateActivityKeys:['published_1','published_1']})),/CAREER_CATALOG_INVALID/);
 assert.throws(()=>careerGPSLearningSuggestions(input({catalog:catalog({resolve(k){return {kind:'formative_context',isEvidence:true,matrixRevision:'m1',catalogRevision:'c1',activityKey:k,competencyKeys:['planning']}}})})),/CAREER_CATALOG_INVALID/);
});
