import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync} from 'node:crypto';
import {fcmConfigured,parseServiceAccount} from '../lib/mobile-push.ts';

test('push credentials must parse as a real Google service account before jobs can be claimed',()=>{
 const privateKey=generateKeyPairSync('rsa',{modulusLength:2048,privateKeyEncoding:{type:'pkcs8',format:'pem'},publicKeyEncoding:{type:'spki',format:'pem'}}).privateKey;
 const valid=JSON.stringify({project_id:'garciloga-qa-audit',client_email:'audit@garciloga-qa-audit.iam.gserviceaccount.com',private_key:privateKey});
 assert.equal(fcmConfigured({FCM_SERVICE_ACCOUNT_JSON:valid}),true);
 assert.equal(parseServiceAccount(valid)?.project_id,'garciloga-qa-audit');
 for(const malformed of [undefined,'','{bad-json','{}',JSON.stringify({project_id:'test',client_email:'test@example.test',private_key:'malformed'}),JSON.stringify({project_id:'test',client_email:'test@example.test',private_key:'-----BEGIN PRIVATE KEY-----\\nfake\\n-----END PRIVATE KEY-----'})]){
  assert.equal(fcmConfigured({FCM_SERVICE_ACCOUNT_JSON:malformed}),false,'invalid JSON or signing key must never count as configured');
  assert.equal(parseServiceAccount(malformed),null);
 }
});
