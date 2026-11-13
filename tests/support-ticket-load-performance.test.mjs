import test from 'node:test';
import assert from 'node:assert/strict';
import {supportTicketLoadFixture,actor} from './helpers/support-ticket-load-fixture.mjs';
const tick=()=>new Promise(resolve=>setImmediate(resolve));

test('list starts its two scoped reads together only after authentication',async()=>{
  const x=supportTicketLoadFixture({kind:'list'}),html=await x.render({q:'Own initial query',created:'image'});
  assert.equal(x.calls.length,2);assert.equal(x.stats.rounds,1);assert.equal(x.events[0],'auth');
  assert.ok(x.calls.every(q=>q.round===1));assert.equal(x.stats.auth,1);assert.equal(x.stats.uuids,1);
  const profile=x.calls.find(q=>q.table==='profiles'),tickets=x.calls.find(q=>q.table==='support_tickets');
  assert.equal(profile.url.searchParams.get('id'),'eq.'+actor);assert.equal(profile.url.searchParams.get('select'),'full_name,plan_name');
  assert.equal(tickets.url.searchParams.get('user_id'),'eq.'+actor);assert.equal(tickets.url.searchParams.get('limit'),'50');
  assert.match(html,/Own support case|Own initial query/);assert.doesNotMatch(html,/Foreign support/);
  assert.equal(x.childProps[0].userId,actor);
});

test('detail secondary reads and locale remain behind the owned ticket gate',async()=>{
  let release,started;const held=new Promise(resolve=>{release=resolve;}),seen=new Promise(resolve=>{started=resolve;});
  const x=supportTicketLoadFixture({hold:operation=>{if(operation.source==='ticket'){started();return held;}}});
  const result=x.render();await seen;await tick();
  assert.deepEqual(x.calls.map(q=>q.source),['ticket']);assert.equal(x.localeCalls.length,0);
  release();const html=await result;assert.equal(x.calls.length,3);assert.equal(x.stats.rounds,2);
  const gate=x.calls[0].url.searchParams;assert.equal(gate.get('id'),'eq.37');assert.equal(gate.get('user_id'),'eq.'+actor);
  assert.ok(x.calls.slice(1).every(q=>q.round===2));assert.equal(x.localeCalls[0].round,2);
  assert.match(html,/Own support answer/);assert.doesNotMatch(html,/Foreign support|Internal note hidden/);
});

test('optional sandbox reads keep their scopes, flags, limits, plan labels and state controls',async()=>{
  const x=supportTicketLoadFixture({sandbox:true,locale:'en'}),html=await x.render({created:'1',state:'stale'});
  assert.equal(x.calls.length,5);assert.equal(x.stats.rounds,2);
  assert.ok(x.calls.slice(1).every(q=>q.round===2));assert.equal(x.localeCalls[0].round,2);
  const snapshot=x.calls.find(q=>q.source==='snapshot').url.searchParams;
  assert.equal(snapshot.get('id'),'eq.37');assert.equal(snapshot.get('user_id'),'eq.'+actor);
  const history=x.calls.find(q=>q.table==='support_ticket_events').url.searchParams;
  assert.equal(history.get('ticket_id'),'eq.37');assert.equal(history.get('limit'),'200');assert.equal(history.get('order'),'id.desc');
  assert.match(html,/Plan actual: pro/);assert.match(html,/Plan al crear: starter/);assert.match(html,/Cerrar caso/);
  assert.doesNotMatch(html,/Foreign support|Internal note hidden/);
});

test('invalid IDs, unauthenticated sessions, foreign/missing/error tickets start no secondary reads',async()=>{
  for(const id of['0','-1','invalid','9007199254740992']){
    const x=supportTicketLoadFixture({id});await assert.rejects(x.render(),/NOT_FOUND/);assert.equal(x.stats.clients,0);assert.equal(x.calls.length,0);
  }
  for(const kind of['list','detail']){
    const x=supportTicketLoadFixture({kind,user:false});await assert.rejects(x.render(),/REDIRECT/);assert.equal(x.calls.length,0);assert.equal(x.localeCalls.length,0);
  }
  for(const options of[{id:'38'},{id:'999'},{errorSource:'ticket'}]){
    const x=supportTicketLoadFixture(options);await assert.rejects(x.render(),/NOT_FOUND/);assert.equal(x.calls.length,1);assert.equal(x.localeCalls.length,0);
  }
});

test('query-valued failures retain existing empty/profile/history fallbacks',async()=>{
  for(const errorSource of['profiles','tickets']){
    const x=supportTicketLoadFixture({kind:'list',errorSource});const html=await x.render();
    assert.match(html,errorSource==='profiles'?/Plan actual: No disponible/:/Todavía no tienes tickets/);
  }
  for(const errorSource of['profiles','snapshot','support_ticket_messages','support_ticket_events']){
    const x=supportTicketLoadFixture({sandbox:true,errorSource});const html=await x.render();
    if(errorSource==='snapshot')assert.match(html,/Plan al crear: No disponible/);
    if(errorSource==='profiles')assert.match(html,/Plan actual: No disponible/);
    assert.doesNotMatch(html,/Foreign support|Internal note hidden/);
  }
});

test('closed tickets preserve reply suppression and production does not enable sandbox histories',async()=>{
  const x=supportTicketLoadFixture({status:'closed'}),html=await x.render();
  assert.doesNotMatch(html,/Enviar respuesta|Cerrar caso|Plan al crear:/);assert.equal(x.stats.uuids,0);
  assert.ok(x.calls.every(q=>q.source!=='snapshot'&&q.table!=='support_ticket_events'));
});

test('locale helper rejection still fails the page instead of rendering a guessed locale',async()=>{
  const x=supportTicketLoadFixture({hold:operation=>{if(operation.source==='locale')throw Error('Synthetic locale unavailable');}});
  await assert.rejects(x.render(),/Synthetic locale unavailable/);await tick();
  assert.equal(x.calls[0].source,'ticket');assert.equal(x.calls[0].url.searchParams.get('user_id'),'eq.'+actor);
});
