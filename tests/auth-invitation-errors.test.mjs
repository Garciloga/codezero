import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {isEmailDeliveryRateLimited} from '../lib/auth-invitation-error.ts';
const read=(path)=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
test('classifies provider email-rate throttling without exposing raw messages',()=>{
 assert.equal(isEmailDeliveryRateLimited({status:429,message:'email rate limit exceeded'}),true);
 assert.equal(isEmailDeliveryRateLimited({code:'over_email_send_rate_limit'}),true);
 assert.equal(isEmailDeliveryRateLimited({message:'Email rate limit exceeded'}),true);
 assert.equal(isEmailDeliveryRateLimited({status:400,message:'invalid email'}),false);
 assert.equal(isEmailDeliveryRateLimited(null),false);
});
test('owner creation and invitation surface explicit HTTP 429, with no email retry',()=>{
 for(const path of ['app/api/admin/users/create/route.ts','app/api/admin/users/invite/route.ts']){
  const source=read(path);
  assert.match(source,/EMAIL_RATE_LIMITED/);
  assert.match(source,/status:.*429/);
  assert.match(source,/isEmailDeliveryRateLimited\(error\)/);
  assert.doesNotMatch(source,/return Response\.json\(\{.*message:error\.message/);
 }
 const ui=read('app/components/owner-user-create.tsx');
 assert.match(ui,/Se alcanzó el límite de correos/);
 assert.match(ui,/desmarca/);
 assert.match(ui,/ya existe/);
 const actions=read('app/components/owner-user-actions.tsx');
 assert.match(actions,/EMAIL_RATE_LIMITED/);
});
