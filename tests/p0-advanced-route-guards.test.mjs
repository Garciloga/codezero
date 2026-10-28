import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const loader=readFileSync(new URL('../lib/advanced-assessment-server.ts',import.meta.url),'utf8');
const page=readFileSync(new URL('../app/decisions/page.tsx',import.meta.url),'utf8');
const step=readFileSync(new URL('../app/api/decisions/step/route.ts',import.meta.url),'utf8');
const submit=readFileSync(new URL('../app/api/decisions/submit/route.ts',import.meta.url),'utf8');

test('shared advanced session gate denies enterprise position-locked learning',()=>{
 const gate=loader.indexOf('if(positionLockEnabled())');
 const done=loader.lastIndexOf('return session;');
 assert.ok(gate>=0&&done>gate);
 assert.match(loader,/if\(org\)return null/);
 assert.match(loader,/\.or\("role\.eq\.learner,learning_position_key\.not\.is\.null"\)\.limit\(1\)/);
 assert.match(loader,/if\(teamError\|\|teams\?\.length\)return null/);
});
test('advanced page, step and submit all require shared guarded session before progress',()=>{
 for(const [name,source] of [['page',page],['step',step],['submit',submit]]){
  assert.match(source,/advancedLearner\(/,name);
 }
 const stepGuard=step.indexOf('const session=await advancedLearner(validated.org)');
 const stepReplay=step.indexOf('replayAdvancedPartial(validated.inputs)');
 assert.ok(stepGuard>=0&&stepReplay>stepGuard);
 const submitGuard=submit.indexOf('const session=await advancedLearner(request.org)');
 const submitRpc=submit.indexOf('admin.rpc("submit_training_practice"');
 assert.ok(submitGuard>=0&&submitRpc>submitGuard);
});
