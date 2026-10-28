import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const page=readFileSync(new URL('../app/role-training/review/page.tsx',import.meta.url),'utf8');
const post=readFileSync(new URL('../app/api/role-training/review/route.ts',import.meta.url),'utf8');
const roleTraining=readFileSync(new URL('../app/api/role-training/route.ts',import.meta.url),'utf8');

test('review dashboard fails closed before loading submission and evidence data',()=>{
 const authorize=page.indexOf('if(!access.allowed)notFound()');
 const data=page.indexOf('const [r,history,runs,votes,catalogResult]');
 assert.ok(authorize>0&&data>authorize,'dashboard requires verified reviewer access first');
 assert.match(page,/learningReviewerAccess\(/);
 assert.match(page,/\.eq\('user_id',session\.user\.id\)\.eq\('active',true\)/);
});
test('review POST denies non-reviewers and self-reviews before admin mutation',()=>{
 const guard=post.indexOf('if(!reviewAccess.allowed||s.user_id===session.user.id)');
 const rpc=post.indexOf("admin.rpc('review_training_practice'");
 const rubric=post.indexOf("reader.from('learning_activity_catalog')");
 assert.ok(guard>0&&rpc>guard&&rubric>guard,'authorization precedes privileged review');
 assert.match(post,/\.eq\('organization_id',s\.organization_id\)\.eq\('user_id',session\.user\.id\)/);
 assert.match(post,/if\(error\)return new Response\(null,\{status:403\}\)/);
});
test('legacy company learning profile cannot omit organization scope',()=>{
 const membership=roleTraining.match(/const membershipAction=\[([^\]]+)\]\.includes\(action\)/)?.[1]??'';
 assert.ok(membership.includes("'profile'"),'profile must be tenant-guarded');
 const authorization=roleTraining.indexOf('if(!access.allowed)return Response.json(');
 const privilegedRpc=roleTraining.indexOf("const admin=createAdminSupabase()");
 assert.ok(authorization>0&&privilegedRpc>authorization,'company role verification before service adapter');
});
