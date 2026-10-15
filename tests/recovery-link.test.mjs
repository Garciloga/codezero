import test from 'node:test';
import assert from 'node:assert/strict';
import { observeRecoveryLink } from '../lib/recovery-link.ts';
const session={user:{id:'learner'},access_token:'synthetic-token'};
const location={pathname:'/reset-password',search:'?code=synthetic&locale=es',hash:''};
function setup({event=null,otpError=null,identity='learner',getSessionError=false,otpUser='learner',otpSession=session,gate=null}={}){
 const states=[],urls=[],calls=[];let listener,unsubscribed=false;
 const auth={
  onAuthStateChange(fn){listener=fn;return {data:{subscription:{unsubscribe(){unsubscribed=true;}}}};},
  async getSession(){calls.push('session');if(gate)await gate;if(getSessionError)throw Error('private-error');if(event)listener(event,session);return {data:{session},error:null};},
  async verifyOtp(params){calls.push(['otp',params]);return {data:{user:{id:otpUser},session:otpSession},error:otpError};},
  async getUser(){calls.push('user');return {data:{user:{id:identity}},error:null};},
  async exchangeCodeForSession(){throw Error('must not exchange the same code twice');}
 };
 return {auth,states,urls,calls,emit:(event,s=session)=>listener(event,s),unsubscribed:()=>unsubscribed,start:(loc=location)=>observeRecoveryLink(auth,loc,url=>urls.push(url),s=>states.push(s))};
}
test('SDK recovery event authorizes a code already processed by initialization without a second exchange',async()=>{
 const c=setup({event:'PASSWORD_RECOVERY'}),o=c.start();await o.settled;
 assert.deepEqual(c.states,[{status:'ready',proof:{userId:'learner',accessToken:'synthetic-token'}}]);assert.deepEqual(c.calls,['session']);assert.deepEqual(c.urls,['/reset-password?locale=es']);o.dispose();assert.ok(c.unsubscribed());
});
test('late PASSWORD_RECOVERY after SDK initialization is accepted',async()=>{
 const c=setup(),o=c.start();await o.settled;assert.equal(c.states.at(-1).status,'invalid');c.emit('PASSWORD_RECOVERY');assert.equal(c.states.at(-1).status,'ready');o.dispose();
});
for(const event of ['SIGNED_IN','INITIAL_SESSION','TOKEN_REFRESHED'])test('ordinary '+event+' never authorizes recovery',async()=>{
 const c=setup({event}),o=c.start();await o.settled;assert.equal(c.states.at(-1).status,'invalid');o.dispose();
});
for(const loc of [
 {...location,search:'?error=access_denied&code=secret'},
 {...location,search:'?error_code=otp_expired'},
 {...location,search:'?code=a&code=b'},
 {...location,search:'?token_hash=a&type=recovery&type=signup'},
 {...location,hash:'#token_hash=b&type=recovery'},
 {...location,search:'?token_hash=a&type=recovery',hash:'#token_hash=b'},
])test('rejected or ambiguous credentials never authorize or reach auth: '+JSON.stringify(loc),async()=>{
 const c=setup({event:'PASSWORD_RECOVERY'}),o=c.start(loc);await o.settled;c.emit('PASSWORD_RECOVERY');assert.deepEqual(c.states,[{status:'invalid',proof:null}]);assert.deepEqual(c.calls,[]);assert.ok(!c.urls[0].includes('secret'));o.dispose();
});
test('explicit recovery OTP must match both the returned session and server identity',async()=>{
 const c=setup(),o=c.start({...location,search:'?token_hash=synthetic&type=recovery'});await o.settled;assert.equal(c.states.at(-1).status,'ready');assert.deepEqual(c.calls,['session',['otp',{token_hash:'synthetic',type:'recovery'}],'user']);o.dispose();
});
for(const options of [{otpError:{status:400}},{identity:'other'},{otpSession:null},{otpSession:{...session,user:{id:'other'}}}])test('OTP rejection or identity mismatch fails closed: '+JSON.stringify(options),async()=>{
 const c=setup(options),o=c.start({...location,search:'?token_hash=synthetic&type=recovery'});await o.settled;c.emit('PASSWORD_RECOVERY');assert.equal(c.states.at(-1).status,'invalid');o.dispose();
});
for(const type of ['signup','invite','magiclink',''])test('OTP type '+type+' cannot authorize password reset',async()=>{
 const c=setup(),o=c.start({...location,search:'?token_hash=synthetic&type='+type});await o.settled;assert.equal(c.states.at(-1).status,'invalid');assert.deepEqual(c.calls,['session']);o.dispose();
});
test('logout and session replacement revoke the in-memory proof',async()=>{
 for(const [event,next] of [['SIGNED_OUT',null],['SIGNED_IN',{...session,user:{id:'other'}}],['TOKEN_REFRESHED',{...session,access_token:'new-token'}]]){
  const c=setup({event:'PASSWORD_RECOVERY'}),o=c.start();await o.settled;c.emit(event,next);assert.deepEqual(c.states.at(-1),{status:'invalid',proof:null});o.dispose();
 }
});
test('initialization failure cleans credentials and does not grant recovery',async()=>{
 const c=setup({getSessionError:true}),o=c.start();await o.settled;assert.equal(c.states.at(-1).status,'invalid');assert.deepEqual(c.urls,['/reset-password?locale=es']);o.dispose();
});
test('unmount stops late events, callbacks and URL writes',async()=>{
 let release;const gate=new Promise(resolve=>{release=resolve;}),c=setup({gate}),o=c.start();o.dispose();release();await o.settled;c.emit('PASSWORD_RECOVERY');assert.deepEqual(c.states,[]);assert.deepEqual(c.urls,[]);assert.ok(c.unsubscribed());
});
