import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CROSS_BROWSER_ENGINES,
  CROSS_BROWSER_PUBLIC_ROUTES,
  CROSS_BROWSER_GUEST_ROUTES,
  validateCrossBrowserQaEnvironment,
} from '../scripts/enterprise-qa-cross-browser-e2e.mjs';

const qa='https://codezero-git-qa-enterprise-integrated-20261016-codezerov1.vercel.app';
const env={QA_BASE_URL:qa,QA_SHARE_URL:qa+'/?_vercel_share='+'Q'.repeat(32),
  CODEZERO_BROWSER_ENGINE:'firefox',VERCEL_ENV:'preview'};
test('cross-browser QA tests require the exact preview host',()=>{
  for(const host of ['https://codezero-nine.vercel.app','https://example.com','http://'+new URL(qa).host]){
    assert.throws(()=>validateCrossBrowserQaEnvironment({...env,QA_BASE_URL:host}));
  }
});
test('cross-browser engine selection rejects unknown engines and production',()=>{
  assert.deepEqual(CROSS_BROWSER_ENGINES,['chromium','firefox','webkit']);
  for(const engine of CROSS_BROWSER_ENGINES)
    assert.equal(validateCrossBrowserQaEnvironment({...env,CODEZERO_BROWSER_ENGINE:engine}).engine,engine);
  assert.throws(()=>validateCrossBrowserQaEnvironment({...env,CODEZERO_BROWSER_ENGINE:'unknown'}),
    /QA_BROWSER_ENGINE_INVALID/);
  assert.throws(()=>validateCrossBrowserQaEnvironment({...env,VERCEL_ENV:'production'}),
    /QA_BROWSER_PRODUCTION_DENIED/);
});
test('cross-browser QA rejects missing, foreign and modified SSO share URL',()=>{
  assert.throws(()=>validateCrossBrowserQaEnvironment({...env,QA_SHARE_URL:''}),
    /QA_PROTECTED_ACCESS_REQUIRED/);
  assert.throws(()=>validateCrossBrowserQaEnvironment({...env,QA_SHARE_URL:'https://example.com/?_vercel_share='+'Q'.repeat(32)}),
    /QA_SHARE_URL_INVALID/);
  assert.throws(()=>validateCrossBrowserQaEnvironment({...env,QA_SHARE_URL:env.QA_SHARE_URL+'&additional=1'}),
    /QA_SHARE_URL_INVALID/);
});
test('cross-browser visitor inventory includes exact public and protected routes',()=>{
  assert.deepEqual(CROSS_BROWSER_PUBLIC_ROUTES,['/','/login','/pricing','/companies','/programas','/contact']);
  assert.deepEqual(CROSS_BROWSER_GUEST_ROUTES,['/dashboard','/profile','/teams']);
  assert.ok(CROSS_BROWSER_PUBLIC_ROUTES.every(s=>!CROSS_BROWSER_GUEST_ROUTES.includes(s)));
});
