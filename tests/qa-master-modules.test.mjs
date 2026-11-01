import {fileURLToPath} from 'node:url';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {QA_MODULES,QA_PROJECT_REF,findModule,QA_PERSONAS,resolveJourneyPath,summarizeChecks} from '../lib/qa-master/catalog.mjs';

test('QA Master is pinned to separate QA Supabase and never production',()=>{
 assert.equal(QA_PROJECT_REF,'lfbviwinvgcydgcpfezp');
 assert.notEqual(QA_PROJECT_REF,'kwfzhpapvpdatdfwhouf');
 assert.deepEqual(QA_PERSONAS,['learner','manager','owner','outsider']);
 const src=readFileSync(new URL('../scripts/qa-master.mjs',import.meta.url),'utf8');
 const target=readFileSync(new URL('../lib/qa-master/target.mjs',import.meta.url),'utf8');
 assert.match(src+target,/QA_PROJECT_REF/);
 assert.match(src+target,/GARCILOGA_QA_ENV_CONFIRMED/);
 assert.match(src+target,/GARCILOGA_QA_DEPLOYMENT_SHA/);
 assert.match(src+target,/GARCILOGA_QA_APPROVED_HOST/);
 assert.match(src,/GARCILOGA_QA_STATE_/);
 assert.match(src,/serviceWorkers:'block'/);
 assert.match(src,/!\['GET','HEAD'\]\.includes\(req\.method\(\)\)/);
 assert.match(src,/binding:'OPERATOR_ATTESTED_NOT_AUTOMATICALLY_VERIFIED'/);
 assert.match(src,/report\.certified=false/);
 assert.match(src,/report\.deploymentAuthorized=false/);
 assert.doesNotMatch(src,/createUser|deleteUser|stripe\.checkout|supabase\.auth\.admin/);
});
test('every module has a stable unique ID, real local contract files and an explicit browser plan',()=>{
 assert.ok(QA_MODULES.length>=20);
 assert.equal(QA_MODULES.length,new Set(QA_MODULES.map(m=>m.id)).size);
 for(const m of QA_MODULES){
  assert.match(m.id,/^[a-z][a-z0-9-]*$/);
  assert.ok(findModule(m.id)===m);
  assert.ok(m.unit.length>0&&m.journeys.length>0,m.id);
  assert.ok(m.requiredAcceptance.includes('stateful-journey'),m.id);
  assert.ok(m.requiredAcceptance.includes('role-and-rls'),m.id);
  for(const path of m.unit){
   assert.match(path,/^tests\/[a-z0-9-]+\.test\.mjs$/);
   assert.ok(existsSync(new URL('../'+path,import.meta.url)),m.id+': '+path);
  }
  for(const j of m.journeys){
   assert.ok(QA_PERSONAS.includes(j.role),m.id+': '+j.role);
   assert.ok(['allow','deny'].includes(j.expect),m.id);
   assert.match(j.path,/^\/(?!\/)/);
   assert.ok(!j.path.startsWith('/api/'),m.id);
   assert.ok(!j.path.includes('://')&&!j.path.includes('..'),m.id);
   assert.ok(j.role!=='outsider'||j.expect==='deny',m.id);
  }
 }
});
test('tenant path resolution fails closed and never interpolates unverified IDs',()=>{
 const j={path:'/teams/{orgA}/academy'};
 assert.throws(()=>resolveJourneyPath(j,'1'),/QA_ORG_A_NOT_VERIFIED/);
 const org='11111111-1111-4111-8111-111111111111';
 assert.equal(resolveJourneyPath(j,org),'/teams/'+org+'/academy');
 assert.equal(resolveJourneyPath({path:'/profile'},null),'/profile');
});
test('a passing code test and read-only route cannot certify a module',()=>{
 const checks=[{id:'unit-contracts',status:'PASS'},{id:'browser-1',status:'PASS'}];
 const summary=summarizeChecks(checks,findModule('soporte').requiredAcceptance);
 assert.equal(summary.status,'BLOCKED');
 assert.ok(summary.missingEvidence.includes('stateful-journey'));
 assert.ok(summary.missingEvidence.includes('role-and-rls'));
 assert.equal(summarizeChecks([...checks,{id:'real-auth',status:'FAIL'}],['real-auth']).status,'FAIL');
 assert.equal(summarizeChecks([...checks,{id:'real-auth',status:'BLOCKED'}],['real-auth']).status,'BLOCKED');
});
test('runner list and unknown-module input are deterministic and never contact a provider',()=>{
 const runner=new URL('../scripts/qa-master.mjs',import.meta.url);
 const list=spawnSync(process.execPath,[fileURLToPath(runner),'--list'],{encoding:'utf8',timeout:5000});
 assert.equal(list.status,0);
 assert.match(list.stdout,/soporte/);
 assert.match(list.stdout,/prisma/);
 const invalid=spawnSync(process.execPath,[fileURLToPath(runner),'--module=not-a-module'],{encoding:'utf8',timeout:5000});
 assert.equal(invalid.status,2);
});
