import test from 'node:test';
import assert from 'node:assert/strict';
import {encryptSlackSecret,decryptSlackSecret,hashSlackState} from '../lib/slack-crypto.mjs';
const env={SLACK_ENCRYPTION_KEY:'a'.repeat(64)};
test('AES-GCM round trip and random IV for each encryption',()=>{
 const token='xoxb-qa-synthetic-no-real-credentials';
 const a=encryptSlackSecret(token,env),b=encryptSlackSecret(token,env);
 assert.notEqual(a,b);
 assert.equal(decryptSlackSecret(a,env),token);
 assert.equal(decryptSlackSecret(b,env),token);
});
test('rejects tampered ciphertext, key mismatch and unconfigured key',()=>{
 const token=encryptSlackSecret('synthetic',env);
 const [iv,tag,payload]=token.split('.');
 assert.throws(()=>decryptSlackSecret([iv,(tag[0]==='A'?'B':'A')+tag.slice(1),payload].join('.'),env));
 assert.throws(()=>decryptSlackSecret(token,{SLACK_ENCRYPTION_KEY:'b'.repeat(64)}));
 assert.throws(()=>encryptSlackSecret('token',{}));
 assert.throws(()=>decryptSlackSecret('invalid',env));
});
test('OAuth state requires 256-bit base64url values',()=>{
 const state='A'.repeat(43);
 assert.match(hashSlackState(state),/^[a-f0-9]{64}$/);
 assert.throws(()=>hashSlackState('short'));
});
