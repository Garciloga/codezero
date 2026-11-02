import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {QA_MODULES} from '../lib/qa-master/catalog.mjs';
import {CRITICAL_JOURNEYS,buildCriticalReport} from '../lib/qa-master/critical-journeys.mjs';
const sha='a'.repeat(40),runner='b'.repeat(40),deployment='dpl_ABC123';
test('independent full-platform master obligations are catalogued under Nara without fake PASS',()=>{
 assert.equal(CRITICAL_JOURNEYS.length,14);
 assert.equal(new Set(CRITICAL_JOURNEYS.map(j=>j.id)).size,14);
 for(const j of CRITICAL_JOURNEYS){
  assert.ok(j.required.length>=3);
  for(const m of j.modules)assert.ok(QA_MODULES.some(x=>x.id===m),m);
 }
 const r=buildCriticalReport({modules:QA_MODULES});
 assert.equal(r.criticalJourneys,14);assert.equal(r.notCovered,14);
 assert.equal(r.blocked,0);assert.equal(r.certified,false);
 assert.ok(r.rows.some(x=>x.id.includes('invoice')&&x.status==='NOT_COVERED'));
});
test('partial browser PASS with teardown and attestation is never full critical certification',()=>{
 const browser={kind:'real-browser-auth',runnerSha:runner,targetSha:sha,targetDeploymentId:deployment,
  teardown:'PASS',checks:[{id:'target-stability',status:'PASS'},{id:'stateful:academia',status:'PASS'},{id:'stateful:finanzas',status:'PASS'}]};
 const r=buildCriticalReport({modules:QA_MODULES,browser,expectedTargetSha:sha,expectedDeploymentId:deployment});
 assert.equal(r.browserEvidenceAttested,true);
 assert.equal(r.notCovered,14);assert.equal(r.certified,false);
 assert.deepEqual(r.rows.find(x=>x.id.includes('invoice')).partialBrowserSignals,[{id:'stateful:finanzas',status:'PASS'}]);
});
test('stale, untrusted or incomplete browser evidence gives zero partial claims',()=>{
 const browser={kind:'real-browser-auth',runnerSha:runner,targetSha:sha,targetDeploymentId:deployment,
  teardown:'FAIL',checks:[{id:'target-stability',status:'PASS'},{id:'stateful:finanzas',status:'PASS'}]};
 for(const overrides of [{},{teardown:'PASS',targetSha:'c'.repeat(40)},{teardown:'PASS',targetDeploymentId:'dpl_OTHER'}]){
  const r=buildCriticalReport({modules:QA_MODULES,browser:{...browser,...overrides},expectedTargetSha:sha,expectedDeploymentId:deployment});
  assert.equal(r.browserEvidenceAttested,false);
  assert.deepEqual(r.rows.find(x=>x.id.includes('invoice')).partialBrowserSignals,[]);
 }
});
test('missing module is BLOCKED, not silently covered',()=>{
 const r=buildCriticalReport({modules:QA_MODULES.filter(x=>x.id!=='pagos')});
 assert.equal(r.rows.find(x=>x.id.startsWith('checkout')).status,'BLOCKED');
 assert.equal(r.productionAuthorized,false);
});
test('critical registry is referenced by both CI and protected browser E2E workflow',()=>{
 const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
 const impact=read('.github/workflows/nara-qa-impact.yml');
 const browser=read('.github/workflows/nara-qa-master-browser.yml');
 for(const workflow of [impact,browser]){
  assert.match(workflow,/qa-master-critical-coverage\.mjs/);
  assert.match(workflow,/critical-coverage\.json/);
 }
});
