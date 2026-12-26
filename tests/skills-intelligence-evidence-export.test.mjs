import test from 'node:test';
import assert from 'node:assert/strict';
import {reviewedPersonalEvidence,personalEvidenceCsv} from '../lib/skills-intelligence/personal-evidence.ts';
const row=(extra={})=>({id:'e1',activity_key:'case-one',independent_key:'activity-one',review_source:'manager',critical_errors:[],observed_at:'2026-11-01T10:00:00Z',kind:'project',...extra});
test('reviewed evidence excludes self-assessments, automatic attempts and critical failures',()=>{
 const result=reviewedPersonalEvidence([row(),row({id:'e2',review_source:'self',independent_key:'self'}),row({id:'e3',review_source:'auto',independent_key:'auto'}),row({id:'e4',independent_key:'failed',critical_errors:['critical']})]);
 assert.deepEqual(result.map(x=>x.id),['e1']);
});
test('newer independent evidence wins without duplicating a repeat submission',()=>{
 const result=reviewedPersonalEvidence([row(),row({id:'e5',observed_at:'2026-11-02T12:00:00Z'})]);
 assert.deepEqual(result.map(x=>x.id),['e5']);
});
test('CSV defangs formulas and never includes private feedback or decision histories',()=>{
 const csv=personalEvidenceCsv([row({activity_key:'=HYPERLINK("danger")',feedback:'PRIVATE_DETAILS',private_decision:'PRIVATE_TREE'})]);
 assert.ok(csv.startsWith('\ufeff'));
 assert.match(csv,/"'=HYPERLINK\(""danger""\)"/);
 assert.doesNotMatch(csv,/PRIVATE_DETAILS|PRIVATE_TREE/);
});
test('CSV with no reviewed evidence returns a truthful empty header only',()=>{
 const csv=personalEvidenceCsv([row({review_source:'self'})]);
 assert.equal(csv.trim().split('\r\n').length,1);
});
