import test from 'node:test';
import assert from 'node:assert/strict';
import {overtimeInboxFixture as fixture} from './helpers/overtime-inbox-fixture.mjs';
function promptFixture(t,answer='Valid reason'){
 const previous=globalThis.window;let prompts=0;
 globalThis.window={prompt:()=>{prompts++;return answer;}};
 t.after(()=>{if(previous===undefined)delete globalThis.window;else globalThis.window=previous;});
 return()=>prompts;
}
test('approve and reject share a synchronous per-request gate before and after render',async t=>{
 const prompts=promptFixture(t);const x=fixture();const buttons=x.buttons();
 const p=buttons[0].props.onClick();await buttons[0].props.onClick();await buttons[1].props.onClick();await x.buttons()[0].props.onClick();
 assert.equal(x.posts.length,1);assert.equal(prompts(),0);
 assert.deepEqual(x.buttons().map(b=>b.props.disabled),[true,true,false,false]);
 assert.equal(x.posts[0].url,'/api/v1/overtime/requests/one/decision');
 assert.deepEqual({...x.posts[0].body,idempotencyKey:undefined},{organizationId:'organization-fixture',decision:'APPROVE',reason:'',idempotencyKey:undefined});
 assert.match(x.posts[0].body.idempotencyKey,/^[0-9a-f-]{36}$/);
 x.resolve(0);await p;assert.equal(x.refreshes(),1);assert.ok(x.buttons().every(b=>!b.props.disabled));
});
test('independent rows remain concurrent and completion clears only its own busy state',async()=>{
 for(const order of [[0,1],[1,0]]){
  const x=fixture();const buttons=x.buttons();const work=[buttons[0].props.onClick(),buttons[2].props.onClick()];
  assert.equal(x.posts.length,2);assert.ok(x.buttons().every(b=>b.props.disabled));
  x.resolve(order[0]);await work[order[0]];
  assert.deepEqual(x.buttons().map(b=>b.props.disabled),order[0]===0?[false,false,true,true]:[true,true,false,false]);
  x.resolve(order[1]);await work[order[1]];assert.ok(x.buttons().every(b=>!b.props.disabled));assert.equal(x.refreshes(),2);
 }
});
test('reject validates the existing prompt, deduplicates it and sends the same reason',async t=>{
 const prompts=promptFixture(t,'  Existing rejection reason  ');const x=fixture(),button=x.buttons()[1];
 const p=button.props.onClick();await button.props.onClick();assert.equal(prompts(),1);assert.equal(x.posts.length,1);
 assert.equal(x.posts[0].body.decision,'REJECT');assert.equal(x.posts[0].body.reason,'  Existing rejection reason  ');
 x.resolve(0);await p;
});
test('cancelled or short rejection leaves the row available without POST or refresh',async t=>{
 promptFixture(t,null);const x=fixture();await x.buttons()[1].props.onClick();assert.equal(x.posts.length,0);
 globalThis.window.prompt=()=> 'no';await x.buttons()[1].props.onClick();assert.equal(x.posts.length,0);
 assert.ok(x.buttons().every(b=>!b.props.disabled));assert.equal(x.refreshes(),0);
 const p=x.buttons()[0].props.onClick();x.resolve(0);await p;
});
test('API errors preserve existing detail/fallback, release the row and permit explicit retry',async()=>{
 const x=fixture();const p=x.buttons()[0].props.onClick();x.resolve(0,{ok:false,code:'FORBIDDEN',data:{detail:'Existing detail'}});await p;
 assert.match(x.html(),/Existing detail/);assert.equal(x.refreshes(),0);assert.ok(x.buttons().every(b=>!b.props.disabled));
 const q=x.buttons()[0].props.onClick();assert.notEqual(x.posts[0].body.idempotencyKey,x.posts[1].body.idempotencyKey);
 x.resolve(1,{ok:false,code:'NETWORK'});await q;assert.match(x.html(),/Existing error: NETWORK/);
});
test('unexpected rejection releases its row while read-only mode has no action controls',async()=>{
 const x=fixture();const p=x.buttons()[0].props.onClick();x.reject(0);await assert.rejects(p,/SYNTHETIC_FAILURE/);
 assert.ok(x.buttons().every(b=>!b.props.disabled));const q=x.buttons()[0].props.onClick();x.resolve(1);await q;
 const readonly=fixture({canEdit:false});assert.deepEqual(readonly.buttons(),[]);assert.match(readonly.html(),/Solo consulta/);assert.equal(readonly.posts.length,0);
});
