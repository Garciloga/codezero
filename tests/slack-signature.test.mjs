import test from 'node:test';
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {verifySlackRequest,validSlackChannelId,allowedSlackCategories} from '../lib/slack-signature.mjs';

const secret='qa-only-signing-secret-never-production';
const timestamp='1793400000', body='{"type":"url_verification","challenge":"hello"}';
const signature='v0='+createHmac('sha256',secret).update('v0:'+timestamp+':'+body).digest('hex');
const request={body,timestamp,signature,secret,nowSeconds:Number(timestamp)};
test('accepts signed raw body and rejects tampering',()=>{
  assert.equal(verifySlackRequest(request),true);
  assert.equal(verifySlackRequest({...request,body:body+' '}),false);
  assert.equal(verifySlackRequest({...request,timestamp:'1793400001'}),false);
  assert.equal(verifySlackRequest({...request,signature:'v0='+'0'.repeat(64)}),false);
  assert.equal(verifySlackRequest({...request,signature:'bogus'}),false);
  assert.equal(verifySlackRequest({...request,secret:'too-short'}),false);
});
test('rejects request replay outside five minutes',()=>{
  assert.equal(verifySlackRequest({...request,nowSeconds:Number(timestamp)+300}),true);
  assert.equal(verifySlackRequest({...request,nowSeconds:Number(timestamp)-300}),true);
  assert.equal(verifySlackRequest({...request,nowSeconds:Number(timestamp)+301}),false);
  assert.equal(verifySlackRequest({...request,nowSeconds:Number(timestamp)-301}),false);
  assert.equal(verifySlackRequest({...request,timestamp:'not-a-timestamp'}),false);
});
test('rejects forged channels and category escalation',()=>{
  assert.equal(validSlackChannelId('C0123456789'),true);
  assert.equal(validSlackChannelId('G0123456789'),true);
  assert.equal(validSlackChannelId('D0123456789'),false);
  assert.equal(validSlackChannelId('../C0123456789'),false);
  assert.equal(allowedSlackCategories(['ticket','weekly']),true);
  assert.equal(allowedSlackCategories([]),true);
  assert.equal(allowedSlackCategories(['ticket','ticket']),false);
  assert.equal(allowedSlackCategories(['employee_salary']),false);
});
