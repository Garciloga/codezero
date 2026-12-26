import test from 'node:test';import assert from 'node:assert/strict';
import {performanceQaOrigin,syntheticQaEmail,qaUuid,qaOnlyDisposable} from '../lib/perf/qa-browser-guards.mjs';
test('only non-production HTTPS QA origins accepted',()=>{
 assert.equal(performanceQaOrigin('https://qa.garciloga.com'),'https://qa.garciloga.com');
 assert.equal(performanceQaOrigin('https://codezero-git-feat-performance-reviews-career-558e3b-codezerov1.vercel.app'),'https://codezero-git-feat-performance-reviews-career-558e3b-codezerov1.vercel.app');
 for(const url of ['https://codezero-mgg64ze4f-codezerov1.vercel.app','https://codezero-69tuhdxmu-codezerov1.vercel.app','https://garciloga.com','https://www.garciloga.com','https://codezero-nine.vercel.app','https://codezero-git-main-codezerov1.vercel.app',
 'https://example.com','http://qa.garciloga.com','https://qa.garciloga.com.evil.com','https://qa.garciloga.com/path',
 'https://qa.garciloga.com/?secret=1','https://user:pass@qa.garciloga.com']){
  assert.throws(()=>performanceQaOrigin(url),/QA_E2E_UNSAFE_TARGET/,url);
 }
});
test('HR write tests only accept deliberately synthetic accounts and isolated QA org',()=>{
 assert.equal(syntheticQaEmail('qa-owner@example.invalid'),'qa-owner@example.invalid');
 assert.throws(()=>syntheticQaEmail('admin@garciloga.com'),/QA_E2E_SYNTHETIC_EMAIL_REQUIRED/);
 assert.throws(()=>syntheticQaEmail('john@gmail.com'),/QA_E2E_SYNTHETIC_EMAIL_REQUIRED/);
 assert.throws(()=>qaOnlyDisposable('false'),/QA_E2E_DISPOSABLE_ORG_REQUIRED/);
 assert.equal(qaOnlyDisposable('YES'),true);
 assert.equal(qaUuid('11111111-1111-4111-8111-111111111111'),'11111111-1111-4111-8111-111111111111');
 assert.throws(()=>qaUuid('x'),/QA_E2E_BAD_UUID/);
});
