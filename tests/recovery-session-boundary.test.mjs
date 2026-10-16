import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {updatePasswordForVerifiedRecovery} from '../lib/account-recovery-guard.ts';
import {recoveryPasswordUpdater} from '../lib/recovery-password-client.ts';
import {requestAccountRecovery} from '../lib/account-recovery-request.ts';
import {accountRecoveryNeutralConfirmation,accountSignupNeutralConfirmation,accountEmailFailureMessage} from '../lib/account-email-feedback.ts';
import {recoveryLocationWithoutSecrets} from '../lib/recovery-location.ts';
const id='00000000-0000-4000-8000-000000000011',other='00000000-0000-4000-8000-000000000022',password='synthetic-example-value';
const jwt=user=>[{alg:'HS256',typ:'JWT'},{sub:user,exp:Math.floor(Date.now()/1000)+3600,aud:'authenticated'}].map(x=>Buffer.from(JSON.stringify(x)).toString('base64url')).join('.')+'.'+Buffer.from('synthetic-not-a-signature').toString('base64url');
const token=jwt(id),otherToken=jwt(other);
const snapshot=()=>({userId:id,accessToken:token,refreshToken:'synthetic-refresh',expiresAt:Math.floor(Date.now()/1000)+3600});
async function provider(run,{wrongIdentity=false,failUpdate=false,emptyUpdate=false}={}){
 const updates=[];const server=http.createServer(async(req,res)=>{
  res.setHeader('content-type','application/json');const actor=req.headers.authorization===`Bearer ${token}`?id:other;
  if(req.url!='/auth/v1/user'){res.writeHead(404);return res.end('{}');}
  if(req.method==='PUT'){let raw='';for await(const part of req)raw+=part;updates.push({actor,password:JSON.parse(raw).password});if(failUpdate){res.writeHead(500);return res.end(JSON.stringify({message:'synthetic provider failure'}));}}
  if(req.method==='PUT' && emptyUpdate)return res.end('{}');
  res.end(JSON.stringify({id:wrongIdentity?other:actor,aud:'authenticated',email:'synthetic@codezero.example.test'}));
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 try {await run(`http://127.0.0.1:${server.address().port}`,updates);}finally{await new Promise(resolve=>server.close(resolve));}
}
test('real SDK keeps mutation bound to the recovered account after shared session switches',()=>provider(async(url,updates)=>{
 let current={user:{id},access_token:token,refresh_token:'synthetic-refresh',expires_at:snapshot().expiresAt};
 const auth={async getSession(){return {data:{session:current},error:null};},async getUser(pinned){assert.equal(pinned,token);return {data:{user:{id}},error:null};}};
 const isolated=recoveryPasswordUpdater(url,'synthetic-publishable');
 const result=await updatePasswordForVerifiedRecovery(auth,{userId:id,accessToken:token},password,async(s,p)=>{
  current={...current,user:{id:other},access_token:otherToken};return isolated(s,p);
 });
 assert.equal(result,'updated');assert.deepEqual(updates,[{actor:id,password}]);assert.equal(current.user.id,other);
}));
test('real SDK rejects an authenticated identity different from the captured target',()=>provider(async(url,updates)=>{
 assert.equal(await recoveryPasswordUpdater(url,'synthetic-publishable')(snapshot(),password),'invalid-session');assert.equal(updates.length,0);
},{wrongIdentity:true}));
test('real SDK reports provider update failure without exposing its response',()=>provider(async(url,updates)=>{
 assert.equal(await recoveryPasswordUpdater(url,'synthetic-publishable')(snapshot(),password),'provider-error');assert.equal(updates.length,1);
},{failUpdate:true}));
test('expired snapshots and weak passwords do not call the isolated provider',async()=>{
 const update=recoveryPasswordUpdater('http://127.0.0.1:1','synthetic-publishable');
 assert.equal(await update({...snapshot(),expiresAt:0},password),'invalid-session');assert.equal(await update(snapshot(),'short'),'invalid-password');
});
test('account existence errors produce exactly the accepted-request response',async()=>{
 const accepted=await requestAccountRecovery({async resetPasswordForEmail(){return {error:null};}},'synthetic@example.test','https://garciloga.example');
 for(const code of ['email_not_found','user_not_found','user_banned','USER_ALREADY_EXISTS','email_exists']){
  assert.equal(await requestAccountRecovery({async resetPasswordForEmail(){return {error:{code,message:'private-recipient'}};}},'synthetic@example.test','https://garciloga.example'),accepted);
  assert.equal(accountEmailFailureMessage({code},'signup'),accountSignupNeutralConfirmation);
 }
 assert.equal(accepted,accountRecoveryNeutralConfirmation);
});
test('rate limiting and service outages remain sanitized operational messages',()=>{
 assert.match(accountEmailFailureMessage({status:429},'recovery'),/límite temporal/);
 assert.match(accountEmailFailureMessage({status:500,message:'private-token'},'recovery'),/No pudimos procesar/);
});
test('query and fragment credentials are removed while preserving locale and anchors',()=>{
 assert.equal(recoveryLocationWithoutSecrets('/reset-password','?code=private&locale=es&token_hash=private','#access_token=private&refresh_token=private'),'/reset-password?locale=es');
 assert.equal(recoveryLocationWithoutSecrets('/reset-password','?locale=pt','#form'),'/reset-password?locale=pt#form');
});
test('rejected error links are scrubbed as completely as accepted links',()=>{
 const result=recoveryLocationWithoutSecrets('/reset-password','?error=denied&error_description=private&code=private&locale=en','#token_hash=private&type=signup&section=form');
 assert.equal(result,'/reset-password?locale=en#section=form');assert.ok(!result.includes('private'));
});
test('all supported credential and provider parameters are removed, including duplicates',()=>{
 const keys=['code','token_hash','type','access_token','refresh_token','token_type','expires_in','expires_at','provider_token','provider_refresh_token','error','error_code','error_description'];
 const params=keys.map(k=>`${k}=private&${k}=other`).join('&');assert.equal(recoveryLocationWithoutSecrets('/reset-password','?'+params,'#'+params),'/reset-password');
});

test('real SDK update response without the target user cannot claim password changed',()=>provider(async(url,updates)=>{
 assert.equal(await recoveryPasswordUpdater(url,'synthetic-publishable')(snapshot(),password),'provider-error');assert.equal(updates.length,1);
},{emptyUpdate:true}));
test('recovery normalizes the email and returns to the requesting browser origin only',async()=>{
 let captured;
 await requestAccountRecovery({async resetPasswordForEmail(...args){captured=args;return {error:null};}},'  Synthetic@Example.test  ','https://qa-preview.example');
 assert.deepEqual(captured,['synthetic@example.test',{redirectTo:'https://qa-preview.example/reset-password'}]);
});
test('bad input, unsafe origins and provider outages do not leak recipient state',async()=>{
 let calls=0;const auth={async resetPasswordForEmail(){calls++;throw Error('private-recipient');}};
 for(const email of ['','bad','a'.repeat(255)+'@example.test'])await requestAccountRecovery(auth,email,'https://qa-preview.example');
 for(const origin of ['javascript:alert(1)','https://qa-preview.example/other','not-a-url'])await requestAccountRecovery(auth,'synthetic@example.test',origin);
 assert.equal(calls,0);
 const result=await requestAccountRecovery(auth,'synthetic@example.test','https://qa-preview.example');assert.ok(!result.includes('private-recipient'));assert.equal(calls,1);
});
