import test from 'node:test';
import assert from 'node:assert/strict';
import {assertQaPreviewUrl,probeEnterpriseQa} from '../scripts/enterprise-qa-http-e2e.mjs';
const QA='https://codezero-git-qa-enterprise-integrated-20261016-codezerov1.vercel.app';
test('only the exact enterprise QA alias is accepted', () => {
 assert.equal(assertQaPreviewUrl(QA),QA);
 for(const u of [
  'https://codezero-nine.vercel.app',
  'https://codezero-codezerov1.vercel.app',
  'http://codezero-git-qa-enterprise-integrated-20261016-codezerov1.vercel.app',
  QA+'/teams',QA+'?foo=1',
  'https://evil.example',
 ]) assert.throws(()=>assertQaPreviewUrl(u),/QA_PREVIEW_URL_REQUIRED/);
});
const response=(status,location,body) => ({
 status,
 headers:{get:key=> key==='location'?location:null},
 json:async()=>body,
});
function mockFetch(origin,overrides={}) {
 return async (url,options) => {
  assert.ok(url.startsWith(origin+'/'));
  const path=url.slice(origin.length);
  if(overrides[path])return overrides[path];
  if(path==='/api/health')return response(200,null,{ok:true,database:true});
  if(['/dashboard','/profile','/teams'].includes(path))return response(307,origin+'/login');
  if(path==='/api/profile/export')return response(401);
  if(path==='/api/teams/accept' || path==='/api/stripe/checkout') {
    assert.equal(options.method,'POST');
    assert.equal(options.headers.origin,'https://attacker.invalid');
    return response(403);
  }
  if(path==='/api/stripe/webhook')return response(503);
  return response(200);
 };
}
test('14 anonymous HTTP QA contracts work when mock app is correctly isolated',async()=>{
 const cases=await probeEnterpriseQa(QA,mockFetch(QA));
 assert.equal(cases.length,14);
 assert.deepEqual(cases.filter(x=>!x.ok),[]);
});
test('HTTP QA detects a foreign tenant view or open dashboard',async()=>{
 const cases=await probeEnterpriseQa(QA,mockFetch(QA,{'/teams':response(200)}));
 assert.deepEqual(cases.filter(x=>!x.ok).map(x=>x.case),['guest redirect /teams']);
});
test('HTTP QA detects Stripe webhook configured in an unapproved preview',async()=>{
 const cases=await probeEnterpriseQa(QA,mockFetch(QA,{'/api/stripe/webhook':response(400)}));
 assert.deepEqual(cases.filter(x=>!x.ok).map(x=>x.case),['Stripe webhook disabled on QA']);
});
test('HTTP QA detects a disconnected database',async()=>{
 const cases=await probeEnterpriseQa(QA,mockFetch(QA,{'/api/health':response(500)}));
 assert.deepEqual(cases.filter(x=>!x.ok).map(x=>x.case),['GET /api/health QA database']);
});
