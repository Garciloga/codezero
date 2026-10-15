import test from 'node:test';
import assert from 'node:assert/strict';
import {updatePasswordForVerifiedRecovery as update} from '../lib/account-recovery-guard.ts';
const id='00000000-0000-4000-8000-000000000011',other='00000000-0000-4000-8000-000000000022';
const password='synthetic-example-value',proof={userId:id,accessToken:'synthetic-token-a'};
const session=()=>({user:{id},access_token:proof.accessToken,refresh_token:'synthetic-refresh',expires_at:Math.floor(Date.now()/1000)+3600});
function setup(){
 const state={session:session(),lookupError:null,sessionError:null,lookups:0,sessions:0,updates:0,afterLookup:null};
 const auth={async getSession(){state.sessions++;return {data:{session:state.session},error:state.sessionError};},async getUser(jwt){assert.equal(jwt,proof.accessToken);state.lookups++;if(state.afterLookup)state.afterLookup();return {data:{user:{id}},error:state.lookupError};}};
 const updater=async (s,p)=>{state.updates++;assert.equal(p,password);assert.ok(Object.isFrozen(s));assert.equal(s.userId,id);assert.equal(s.accessToken,proof.accessToken);return 'updated';};
 return {state,auth,updater};
}
test('verified token and identity update once through the frozen updater',async()=>{const {state,auth,updater}=setup();assert.equal(await update(auth,proof,password,updater),'updated');assert.equal(state.updates,1);});
test('missing proof and short password never contact the provider',async()=>{const {state,auth,updater}=setup();assert.equal(await update(auth,null,password,updater),'invalid-session');assert.equal(await update(auth,proof,'short',updater),'invalid-password');assert.equal(state.sessions,0);assert.equal(state.updates,0);});
test('different user, token, signed-out or expired session is denied before mutation',async()=>{
 for(const change of [null,{...session(),user:{id:other}},{...session(),access_token:'different-token'},{...session(),expires_at:0},{...session(),expires_at:undefined}]){
  const {state,auth,updater}=setup();state.session=change;assert.equal(await update(auth,proof,password,updater),'invalid-session');assert.equal(state.updates,0);
 }
});
test('provider identity mismatch and errors cannot grant recovery',async()=>{
 const {state,auth,updater}=setup();state.lookupError={status:401};assert.equal(await update(auth,proof,password,updater),'invalid-session');assert.equal(state.updates,0);
 auth.getUser=async()=>({data:{user:{id:other}},error:null});assert.equal(await update(auth,proof,password,updater),'invalid-session');assert.equal(state.updates,0);
});
test('session switch or logout while getUser waits aborts before update',async()=>{
 for(const replacement of [null,{...session(),user:{id:other},access_token:'other-token'}]){
  const {state,auth,updater}=setup();state.afterLookup=()=>state.session=replacement;
  assert.equal(await update(auth,proof,password,updater),'invalid-session');assert.equal(state.updates,0);
 }
});
test('mutable caller proof and session cannot change the captured target after verification',async()=>{
 const {state,auth}=setup(),mutable={...proof};state.afterLookup=()=>{mutable.userId=other;mutable.accessToken='other-token';};
 let captured;const result=await update(auth,mutable,password,async(s)=>{state.session={...session(),user:{id:other}};captured=s;return 'updated';});
 assert.equal(result,'updated');assert.equal(captured.userId,id);assert.equal(captured.accessToken,proof.accessToken);
});
test('provider rejection and thrown operations never falsely report success',async()=>{
 const {auth,updater}=setup();assert.equal(await update(auth,proof,password,async()=> 'provider-error'),'provider-error');
 assert.equal(await update(auth,proof,password,async()=>{throw Error('private-token');}),'provider-error');
 auth.getSession=async()=>{throw Error('private-token');};assert.equal(await update(auth,proof,password,updater),'provider-error');
});
