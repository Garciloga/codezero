import test from 'node:test';
import assert from 'node:assert/strict';
import {assertQaShareUrl} from '../scripts/enterprise-qa-browser-e2e.mjs';
import {assertQaPreviewUrl} from '../scripts/enterprise-qa-http-e2e.mjs';

const qa='https://codezero-git-qa-enterprise-integrated-20261016-codezerov1.vercel.app';
test('browser QA links are restricted to the exact protected preview',()=>{
 const origin=assertQaPreviewUrl(qa);
 assert.equal(assertQaShareUrl('',origin),null);
 const sample=origin+'/?_vercel_share='+'Q'.repeat(32);
 assert.equal(assertQaShareUrl(sample,origin),sample);
 for(const value of [
  origin+'/',origin+'/?notShare='+('Q'.repeat(32)),
  origin+'/?_vercel_share='+('Q'.repeat(32))+'&extra=1',
  origin+'/?_vercel_share=x',
  origin+'/?_vercel_share='+('Q'.repeat(32))+'#fragment',
  'https://codezero-nine.vercel.app/?_vercel_share='+('Q'.repeat(32)),
  origin+'/dashboard?_vercel_share='+('Q'.repeat(32)),
  'http://codezero-git-qa-enterprise-integrated-20261016-codezerov1.vercel.app/?_vercel_share='+('Q'.repeat(32)),
 ]) assert.throws(()=>assertQaShareUrl(value,origin),/QA_SHARE_URL_INVALID/);
});
