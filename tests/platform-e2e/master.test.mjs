import {test} from 'node:test';
import assert from 'node:assert/strict';
import {scan,routePath,excluded,verdict} from '../../scripts/platform-e2e/master.mjs';
test('new API methods and dynamic pages remain uncovered',()=>{
 const rows=scan(['app/(public)/page.tsx','app/teams/[id]/page.tsx','app/api/new/route.ts'],()=> 'export async function POST(){}; export const GET=handler;');
 assert.equal(rows.length,4);assert.ok(rows.every(r=>r.status==='NOT_COVERED'));
 assert.ok(rows.some(r=>r.id==='POST /api/new'));assert.ok(rows.some(r=>r.id==='UI /teams/[id]'));
 assert.equal(routePath('app/(public)/page.tsx'),'/');
});
test('only QA laboratory is excluded; customer support remains inventoried',()=>{
 assert.equal(excluded('app/api/nara-qa/run/route.ts'),true);
 assert.equal(excluded('app/api/nara/desarrollo/route.ts'),false);
 assert.equal(scan(['app/api/nara-qa/run/route.ts'],()=> '').length,0);
});
test('missing, partial, blocked and failed evidence cannot certify launch',()=>{
 for(const rows of [[],[{status:'NOT_COVERED'}],[{status:'BLOCKED'}],[{status:'PASS'},{status:'NOT_COVERED'}]])assert.equal(verdict(rows),'INCOMPLETE EVIDENCE');
 assert.equal(verdict([{status:'FAIL'}]),'NOT READY FOR LAUNCH');
 assert.equal(verdict([{status:'REGRESSION'}]),'NOT READY FOR LAUNCH');
 assert.equal(verdict([{status:'PASS'}]),'READY FOR LAUNCH');
});
