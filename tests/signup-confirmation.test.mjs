import test from 'node:test';
import assert from 'node:assert/strict';
import { confirmSignup } from '../lib/signup-confirmation.mjs';
const origin = 'https://pilot.example/auth/callback';
function client({exchangeError = null, userError = null, session = {user:{id:'learner'}}, user = {id:'learner',email_confirmed_at:'2026-10-15T22:00:00Z'}} = {}) {
  const calls = [];
  return { calls, create: async () => ({auth:{
    exchangeCodeForSession: async code => {calls.push(['exchange',code]);return {data:{session},error:exchangeError};},
    getUser: async () => {calls.push(['getUser']);return {data:{user},error:userError};}
  }}) };
}
test('confirmation requires an exchanged session and the same server-verified confirmed identity',async()=>{
 const c=client();assert.equal(await confirmSignup(origin+'?code=one-use-code',c.create),'verified');
 assert.deepEqual(c.calls,[['exchange','one-use-code'],['getUser']]);
});
for(const query of ['', '?code=', '?code=a&code=b', '?code=a&error=access_denied', '?error_code=otp_expired&code=a', '?error_description=expired&code=a', '?code=%20', '?code=a%0Ab', '?code='+ 'a'.repeat(2049)]) {
 test('invalid callback is rejected before auth: '+query.slice(0,60),async()=>{
  const c=client();assert.equal(await confirmSignup(origin+query,c.create),'invalid');assert.deepEqual(c.calls,[]);
 });
}
test('malformed URL fails closed before auth',async()=>{const c=client();assert.equal(await confirmSignup('not-a-url',c.create),'invalid');assert.deepEqual(c.calls,[]);});
for(const code of ['otp_expired','flow_state_expired','bad_code_verifier','flow_state_not_found'])test('invalid or consumed PKCE code: '+code,async()=>{
 const c=client({exchangeError:{code,status:400}});assert.equal(await confirmSignup(origin+'?code=a',c.create),'invalid');assert.equal(c.calls.length,1);
});
for(const error of [{name:'AuthRetryableFetchError',status:0},{code:'over_request_rate_limit',status:429},{code:'unexpected_failure',status:500},{status:503}])test('temporary auth failure is not presented as an invalid link: '+JSON.stringify(error),async()=>{
 for(const field of ['exchangeError','userError']){const c=client({[field]:error});assert.equal(await confirmSignup(origin+'?code=a',c.create),'unavailable');}
});
test('network or client creation failure never claims confirmation',async()=>{assert.equal(await confirmSignup(origin+'?code=a',async()=>{throw Error('offline');}),'unavailable');});
for(const options of [{session:null},{session:{}},{user:null},{user:{id:'learner'}},{user:{id:'other',email_confirmed_at:'2026-10-15'}},{userError:{status:401}}])test('missing or mismatched confirmation cannot pass: '+JSON.stringify(options),async()=>{
 const c=client(options);assert.equal(await confirmSignup(origin+'?code=a',c.create),'invalid');
});
