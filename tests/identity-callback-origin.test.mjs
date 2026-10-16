import test from 'node:test';
import assert from 'node:assert/strict';
import {signupCallbackResponse} from '../lib/identity-access/signup-callback-response.mjs';
const callback='https://callback.example/auth/callback?code=pkce-secret&token_hash=sensitive&access_token=private';

test('configured HTTPS origin decides redirect host and strips all callback credentials',()=>{
  for(const state of ['verified','invalid','unavailable']){
    const response=signupCallbackResponse(callback,state,'https://app.garciloga.example/');
    assert.equal(response.status,303);
    const location=response.headers.get('location');
    assert.ok(location.startsWith('https://app.garciloga.example/login'));
    for(const secret of ['pkce-secret','token_hash','access_token','callback.example','sensitive','private'])
      assert.equal(location.includes(secret),false,secret);
    assert.equal(response.headers.get('cache-control'),'private, no-store, max-age=0');
    assert.equal(response.headers.get('referrer-policy'),'no-referrer');
  }
});
test('arbitrary production request hosts are never usable without canonical app URL',()=>{
  for(const url of ['https://evil.example/auth/callback?code=private', 'https://app.garciloga.example/auth/callback?code=x',
    'https://user:pass@attacker.example/auth/callback','http://evil.example/auth/callback']){
    const response=signupCallbackResponse(url,'verified',undefined);
    assert.equal(response.status,503,url);
    assert.equal(response.headers.has('location'),false);
  }
});
test('local development can redirect to its own local origin when no canonical URL exists',()=>{
  for(const url of ['http://localhost:3000/auth/callback?code=x',
    'http://127.0.0.1:3001/auth/callback?code=y',
    'http://[::1]:3002/auth/callback?code=z']){
    const response=signupCallbackResponse(url,'verified',undefined);
    assert.equal(response.status,303,url);
    assert.equal(response.headers.get('location'),new URL('/login',url).toString());
  }
});
test('invalid canonical application URLs always fail closed',()=>{
  const bad=[null,'','  ','not a url','//evil.example','javascript:alert(1)','ftp://evil.example',
    'http://public.example','https://user:pass@app.example',
    'https://app.example/login','https://app.example/?code=secret','https://app.example/#token'];
  for(const value of bad){
    const response=signupCallbackResponse(callback,'verified',value);
    assert.equal(response.status,503,String(value));
    assert.equal(response.headers.has('location'),false);
  }
});
test('known states map only to static login route and approved query labels',()=>{
  assert.equal(signupCallbackResponse(callback,'verified','https://app.example/').headers.get('location'),'https://app.example/login');
  assert.equal(signupCallbackResponse(callback,'invalid','https://app.example/').headers.get('location'),'https://app.example/login?confirmacion=invalida');
  assert.equal(signupCallbackResponse(callback,'unexpected','https://app.example/').headers.get('location'),'https://app.example/login?confirmacion=no_disponible');
});
