import test from 'node:test';
import assert from 'node:assert/strict';
import {confirmSignup} from '../lib/signup-confirmation.mjs';
import {signupCallbackResponse} from '../lib/identity-access/signup-callback-response.mjs';
const ME = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const OTHER = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const user = id => ({id, email_confirmed_at: '2026-10-16T15:00:00Z'});
function auth({exchangedUser=user(ME), sessionUser=user(ME), currentUser=user(ME), exchangeError=null, identityError=null}={}) {
  let exchanged=0, identities=0;
  return {create:async()=>({auth:{
    exchangeCodeForSession: async code=>{exchanged++;assert.equal(code,'one-use-code');return {data:{user:exchangedUser,session:{user:sessionUser}},error:exchangeError}},
    getUser:async()=>{identities++;return {data:{user:currentUser},error:identityError}}
  }}),get calls(){return {exchanged,identities}}};
}
const url='https://preview.example.test/auth/callback?code=one-use-code';
test('PKCE signup confirms only exchanged and server-verified matching identity', async()=>{
  const sdk=auth();
  assert.equal(await confirmSignup(url,sdk.create),'verified');
  assert.deepEqual(sdk.calls,{exchanged:1,identities:1});
});
test('wrong user, unconfirmed email, or missing session always fail closed', async()=>{
  const cases=[
    {sessionUser:user(OTHER)},{currentUser:user(OTHER)},
    {exchangedUser:{id:ME,email_confirmed_at:null}},
    {currentUser:{id:ME,email_confirmed_at:null}},
    {exchangedUser:null}, {sessionUser:null}, {currentUser:null},
    {exchangeError:{message:'expired'}},{identityError:{message:'offline'}}
  ];
  for(const opts of cases)assert.equal(await confirmSignup(url,auth(opts).create),'invalid');
});
test('malformed or injected callback URLs do not reach Supabase SDK',async()=>{
  for(const u of [
    'not a url','https://preview.example.test/auth/callback',
    url+'&code=another',url+'&error=denied',url+'&error_code=bad',
    url+'&token_hash=fake',url+'&access_token=fake',url+'&refresh_token=fake',
    'https://preview.example.test/auth/callback?code='+'x'.repeat(2049)
  ]){
    const sdk=auth();assert.equal(await confirmSignup(u,sdk.create),'invalid');
    assert.deepEqual(sdk.calls,{exchanged:0,identities:0});
  }
});
test('provider outage reported without throwing or exposing internals',async()=>{
  assert.equal(await confirmSignup(url, async()=>{throw Error('private-key')}),'unavailable');
});
test('callback removes all PKCE secrets from browser URL for each outcome',()=>{
  const full=url+'&access_token=secret#refresh_token=secret';
  for(const state of ['verified','invalid','unavailable']){
    const result=signupCallbackResponse(full,state,'https://app.example.test');
    assert.equal(result.status,303); assert.equal(result.headers.get('Cache-Control'),'private, no-store, max-age=0');
    assert.equal(result.headers.get('Referrer-Policy'),'no-referrer');
    const next=new URL(result.headers.get('location'));
    assert.equal(next.origin,'https://app.example.test');assert.equal(next.pathname,'/login');
    assert.ok(!result.headers.get('location').includes('secret'));
    assert.ok(!result.headers.get('location').includes('one-use-code'));
  }
});
test('callback denies unsafe canonical URLs, missing public origins and injected hosts',()=>{
  for(const app of ['javascript:alert(1)','http://evil.example','https://a.example/#bad','https://a.example/?code=bad','https://alice:pass@a.example/']) {
    assert.equal(signupCallbackResponse(url,'verified',app).status,503);
  }
  assert.equal(signupCallbackResponse('https://preview.example.test/auth/callback?code=secret','verified').status,503);
  assert.equal(signupCallbackResponse('http://localhost:3000/auth/callback?code=secret','verified').headers.get('location'),'http://localhost:3000/login');
});
