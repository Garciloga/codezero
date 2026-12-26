import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const mixedPost=readFileSync(new URL('../app/api/role-training/mixed/route.ts',import.meta.url),'utf8');
const mixedPage=readFileSync(new URL('../app/role-training/mixed/page.tsx',import.meta.url),'utf8');
const approvalPost=readFileSync(new URL('../app/api/role-training/approval-flow/route.ts',import.meta.url),'utf8');

test('mixed POST refuses company access before service-role submission',()=>{
 const policy=mixedPost.indexOf('if(positionLockEnabled())');
 const rpc=mixedPost.indexOf("createAdminSupabase().rpc('submit_mixed_training'");
 assert.ok(policy>=0&&rpc>policy);
 assert.match(mixedPost,/if\(org\)return Response\.json\(\{error:'ASSIGNED_POSITION_ROUTE_ONLY'\}/);
 assert.match(mixedPost,/\.or\('role\.eq\.learner,learning_position_key\.not\.is\.null'\)/);
});
test('mixed GET refuses company access before person and artifact data are loaded',()=>{
 const policy=mixedPage.indexOf('if(positionLockEnabled())');
 const person=mixedPage.indexOf('const person=await trainingPerson(');
 assert.ok(policy>=0&&person>policy);
 assert.match(mixedPage,/if\(org\)notFound\(\)/);
 assert.match(mixedPage,/if\(teamError\|\|teams\?\.length\)notFound\(\)/);
});
test('approval flow mutations verify active company manager before service role RPC',()=>{
 const membership=approvalPost.indexOf("from('organization_memberships')");
 const denial=approvalPost.indexOf("error:'MANAGER_REQUIRED'");
 const rpc=approvalPost.indexOf("createAdminSupabase().rpc('save_project_review_flow'");
 assert.ok(membership>=0&&denial>membership&&rpc>denial);
 assert.match(approvalPost,/\.eq\('organization_id',org\)\.eq\('user_id',session\.user\.id\)/);
 assert.match(approvalPost,/\['owner','admin','manager','supervisor'\]\.includes\(leader\.role\)/);
});
