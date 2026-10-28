import test from 'node:test';
import assert from 'node:assert/strict';
import {changedPaths,overlappingPaths,ORBIT_X_REFS,workstreamPreflight} from '../scripts/orbit-x-workstream-preflight.mjs';

test('reads new, modified, deleted and BOTH paths of renamed files',()=>{
 const lines='M\tapp/analytics/analytics-screen.tsx\nA\ttests/new.test.mjs\nD\tapp/old.tsx\nR096\tapp/components/old.tsx\tapp/components/new.tsx\nC100\tdocs/original.md\tdocs/copy.md\n';
 assert.deepEqual(changedPaths(lines),[
  'app/analytics/analytics-screen.tsx','app/components/new.tsx','app/components/old.tsx',
  'app/old.tsx','docs/copy.md','docs/original.md','tests/new.test.mjs'
 ]);
 assert.deepEqual(changedPaths(''),[]);
 assert.throws(()=>changedPaths('BAD\tfile'),/INVALID_GIT_DIFF/);
});
test('detects shared-file edits across independent branches without duplicating same-front paths',()=>{
 const overlaps=overlappingPaths({
  master:['lib/orbit-report.ts','docs/orbit-x/workstreams/00-master.md'],
  design:['app/layout.tsx','app/components/shared.css','app/components/shared.css'],
  prisma:['app/components/detroid/experience/decision-tree.tsx','app/components/shared.css'],
  mobile:['app/components/mobile-tabs.tsx','app/components/shared.css']
 });
 assert.deepEqual(overlaps,[{file:'app/components/shared.css',fronts:['design','mobile','prisma']}]);
 assert.deepEqual(overlappingPaths({master:['a'],design:['b'],prisma:[],mobile:[]}),[]);
});
test('preflight references remain isolated and refuse an unpinned base',()=>{
 assert.equal(Object.keys(ORBIT_X_REFS).length,4);
 assert.equal(ORBIT_X_REFS.master,'feat/orbit-x-integral-20261028');
 assert.equal(ORBIT_X_REFS.design,'feat/orbit-x-f1-design-system');
 assert.equal(ORBIT_X_REFS.prisma,'feat/orbit-x-f2-prisma-experience');
 assert.equal(ORBIT_X_REFS.mobile,'feat/orbit-x-f3-mobile-android');
 assert.throws(()=>workstreamPreflight('main'),/INVALID_BASE_SHA/);
 assert.throws(()=>workstreamPreflight('deadbeef'),/INVALID_BASE_SHA/);
});
