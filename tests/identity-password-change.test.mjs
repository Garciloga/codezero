import test from 'node:test';
import assert from 'node:assert/strict';
import { validPasswordChange, verifyCurrentPasswordWithIsolatedClient,
  changeAuthenticatedPassword, readSmallPasswordChangeJson } from '../lib/identity-access/password-change.mjs';
const USER='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const OTHER='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const OLD='Previous-verified-passphrase';
const NEXT='This-is-a-new-strong-passphrase';
const me={id:USER,email:'synthetic@example.test',email_confirmed_at:'2026-01-01T12:00:00Z'};
function auth(user=me, changeResult={data:{user:me},error:null}) {
  let updateCount=0;
  const calls=[];
  return {auth:{getUser:async()=>({data:{user},error:null}), updateUser:async payload=>{updateCount++;calls.push(payload);return changeResult}},
    calls, get updateCount(){return updateCount}};
}
test('new password must be at least 12 and different from the current secret',()=>{
 assert.equal(validPasswordChange(OLD,NEXT),true);
 for(const pair of [['',NEXT],[OLD,'tiny'],[OLD,OLD],[1,NEXT],[OLD,null],[OLD,'a'.repeat(257)]])
  assert.equal(validPasswordChange(...pair),false);
});
test('confirmed user with old secret verified can update only that same identity',async()=>{
 const obj=auth();let verifiedEmail;
 const status=await changeAuthenticatedPassword(obj.auth,async(email,password)=>{verifiedEmail=email;assert.equal(password,OLD);return USER;}, OLD,NEXT);
 assert.equal(status,204);assert.equal(verifiedEmail,me.email);
 assert.deepEqual(obj.calls,[{password:NEXT,current_password:OLD}]);
});
test('wrong password, mismatched user and unverified accounts never mutate password',async()=>{
 for(const bad of [null,OTHER]){
  const obj=auth();assert.equal(await changeAuthenticatedPassword(obj.auth,async()=>bad,OLD,NEXT),403);assert.equal(obj.updateCount,0);
 }
 for(const user of [null,{...me,email_confirmed_at:null},{...me,is_anonymous:true},{...me,email:''}]) {
  const obj=auth(user);assert.equal(await changeAuthenticatedPassword(obj.auth,async()=>USER,OLD,NEXT),401);assert.equal(obj.updateCount,0);
 }
});
test('session switch during verification cannot change a different account',async()=>{
 const obj=auth();let index=0;
 obj.auth.getUser=async()=>({data:{user:index++===0?me:{...me,id:OTHER}},error:null});
 assert.equal(await changeAuthenticatedPassword(obj.auth,async()=>USER,OLD,NEXT),401);assert.equal(obj.updateCount,0);
});
test('provider update failure and missing returned identity cannot claim success',async()=>{
 const failure=auth(me,{data:{user:null},error:{message:'private-provider-error'}});
 assert.equal(await changeAuthenticatedPassword(failure.auth,async()=>USER,OLD,NEXT),422);
 const mismatch=auth(me,{data:{user:{id:OTHER}},error:null});
 assert.equal(await changeAuthenticatedPassword(mismatch.auth,async()=>USER,OLD,NEXT),422);
});
test('isolated verification always closes temporary session locally; never globally',async()=>{
 const scopes=[];
 const make=(userId=USER,signOutError=null)=>async()=>({auth:{
   signInWithPassword:async()=>({data:{user:{id:userId},session:{access_token:'synthetic'}},error:null}),
   getUser:async()=>({data:{user:{id:userId}},error:null}),
   signOut:async({scope})=>{scopes.push(scope);return {error:signOutError}}
 }});
 assert.equal(await verifyCurrentPasswordWithIsolatedClient(make(),me.email,OLD),USER);
 assert.deepEqual(scopes,['local']);
 assert.equal(await verifyCurrentPasswordWithIsolatedClient(make(USER,{message:'failure'}),me.email,OLD),null);
});
test('temporary verifier denies inconsistent authentication and cleans up',async()=>{
 let called=0;
 const make=async()=>({auth:{
  signInWithPassword:async()=>({data:{user:{id:USER},session:{}},error:null}),
  getUser:async()=>({data:{user:{id:OTHER}},error:null}),
  signOut:async()=>{called++;return {error:null}}
 }});
 assert.equal(await verifyCurrentPasswordWithIsolatedClient(make,me.email,OLD),null);
 assert.equal(called,1);
});
test('JSON password body refuses content-type mismatch, invalid bodies and oversize',async()=>{
 const req=(body,type='application/json')=>new Request('https://example.test/api/identity-access/password', {method:'POST',headers:{'content-type':type},body});
 assert.equal((await readSmallPasswordChangeJson(req(JSON.stringify({currentPassword:OLD,newPassword:NEXT})))).status,200);
 assert.equal((await readSmallPasswordChangeJson(req('{invalid'))).status,400);
 assert.equal((await readSmallPasswordChangeJson(req('[]'))).status,400);
 assert.equal((await readSmallPasswordChangeJson(req('x'.repeat(4100)))).status,413);
 assert.equal((await readSmallPasswordChangeJson(req('{}','text/plain'))).status,415);
});
