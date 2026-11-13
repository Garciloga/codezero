import test from 'node:test';
import assert from 'node:assert/strict';
import {presenceInboxFixture as fixture,flushPresence as flush} from './helpers/presence-inbox-action-fixture.mjs';
test('confirm/dispute share a synchronous per-entry gate, including the awaited refresh',async t=>{
 const x=await fixture();t.after(x.dispose);const buttons=x.buttons();
 buttons[0].props.onClick();buttons[0].props.onClick();buttons[1].props.onClick();x.buttons()[0].props.onClick();
 assert.equal(x.posts.length,1);assert.deepEqual(x.buttons().map(b=>b.props.disabled),[true,true,false,false]);
 assert.deepEqual(x.posts[0].body,{organizationId:'organization-fixture',id:'one',decision:'CONFIRMED',reason:''});
 assert.equal(x.posts[0].url,'/api/v1/presence/review');assert.equal(x.posts[0].options.credentials,'same-origin');
 assert.deepEqual(x.posts[0].options.headers,{'Content-Type':'application/json'});
 x.holdReads();x.resolve(0);await flush();assert.equal(x.reads.length,2);
 x.buttons()[0].props.onClick();assert.equal(x.posts.length,1);assert.equal(x.buttons()[0].props.disabled,true);
 x.releaseRead();await flush();assert.ok(x.buttons().every(b=>!b.props.disabled));
 assert.deepEqual(x.reads[0],{url:'/api/v1/presence/review?organizationId=organization-fixture',options:{credentials:'same-origin',cache:'no-store'}});
});
test('independent pending entries survive either completion order',async()=>{
 for(const order of [[0,1],[1,0]]){
  const x=await fixture();try{
   const b=x.buttons();b[0].props.onClick();b[2].props.onClick();assert.equal(x.posts.length,2);assert.ok(x.buttons().every(b=>b.props.disabled));
   x.resolve(order[0]);await flush();assert.deepEqual(x.buttons().map(b=>b.props.disabled),order[0]===0?[false,false,true,true]:[true,true,false,false]);
   x.resolve(order[1]);await flush();assert.ok(x.buttons().every(b=>!b.props.disabled));
  }finally{x.dispose();}
 }
});
test('invalid dispute does not lock the entry; a corrected reason is sent unchanged once',async t=>{
 const x=await fixture();t.after(x.dispose);x.buttons()[1].props.onClick();assert.equal(x.posts.length,0);
 assert.match(x.html(),/Escribe un motivo de al menos cinco caracteres/);assert.ok(x.buttons().every(b=>!b.props.disabled));
 x.note(0,'  Existing reason  ');const b=x.buttons()[1];b.props.onClick();b.props.onClick();assert.equal(x.posts.length,1);
 assert.equal(x.posts[0].body.reason,'  Existing reason  ');assert.equal(x.posts[0].body.decision,'DISPUTED');x.resolve(0);await flush();
});
test('HTTP, network and malformed response errors release the entry and allow retry',async t=>{
 const x=await fixture();t.after(x.dispose);
 for(const [i,failure]of ['http','network','json'].entries()){
  x.buttons()[0].props.onClick();assert.equal(x.posts.length,i+1);
  if(failure==='http')x.resolve(i,{error:'EXISTING_FAILURE'},409);else if(failure==='network')x.reject(i);else x.malformed(i);
  await flush();assert.ok(x.buttons().every(b=>!b.props.disabled));assert.match(x.html(),/role="alert"/);
 }
 assert.equal(x.reads.length,1);
});
test('failed awaited refresh retains its error and releases the entry',async t=>{
 const x=await fixture();t.after(x.dispose);x.holdReads();x.buttons()[0].props.onClick();x.resolve(0);await flush();
 x.releaseRead(0,{error:'REFRESH_UNAVAILABLE'},503);await flush();assert.match(x.html(),/REFRESH_UNAVAILABLE/);
 assert.ok(x.buttons().every(b=>!b.props.disabled));assert.equal(x.posts.length,1);
});
test('read-only users and own entries keep action controls hidden',async()=>{
 const editable=await fixture();try{assert.equal(editable.buttons().length,4);assert.match(editable.html(),/Otro responsable debe revisar tu propia entrada/);}finally{editable.dispose();}
 const readonly=await fixture({canEdit:false});try{assert.equal(readonly.buttons().length,0);assert.equal(readonly.posts.length,0);}finally{readonly.dispose();}
});
