import test from 'node:test';
import assert from 'node:assert/strict';
import {helpPageFixture as fixture} from './helpers/help-page-fixture.mjs';

test('independent help reads share a round after authentication without adding queries', async () => {
  for(const [enabled,user,count] of [[false,{id:'member-a'},1],[true,{id:'member-a'},2],[true,null,1]]){
    const x=fixture({user});await x.render(enabled);
    assert.equal(x.stats.rounds,1);assert.equal(x.stats.auth,1);assert.equal(x.calls.length,count);
    assert.equal(x.events[0],'auth');
  }
});

test('no help query or localization helper starts while authentication is unresolved', async () => {
  let release;const gate=new Promise(resolve=>{release=resolve;});
  const x=fixture({holdAuth:()=>gate});const rendering=x.render(true);
  try{await new Promise(resolve=>setImmediate(resolve));assert.deepEqual(x.events,[]);assert.deepEqual(x.calls,[]);}
  finally{release();await rendering;}
});

test('FAQ query errors preserve empty rendering and helper/transport rejections still fail the page', async () => {
  const x=fixture({faqError:true});const html=await x.render(true);
  assert.ok(!html.includes('Pregunta 99'));assert.equal(x.nara.length,1);
  for(const rejectSource of ['translator','locale','support_faqs','support_tickets']){
    const y=fixture({rejectSource});await assert.rejects(()=>y.render(true),/SYNTHETIC_UNAVAILABLE/);
  }
});

test('disabled Nara skips private ticket reads and empty searches skip FAQ normalization', async t => {
  const x = fixture();
  const html = await x.render(false);
  assert.equal(x.calls.length, 1);
  assert.equal(x.calls[0].table, 'support_faqs');
  assert.equal(x.translations(), 0);
  assert.equal(x.nara.length, 0);
  assert.ok(html.includes('Pregunta 99'));
  assert.ok(html.includes('Mis tickets'));
  assert.ok(!html.includes('PRIVATE_SUBJECT'));
  t.diagnostic('100-FAQ fixture: ticket queries 1→0 when Nara is disabled; search-only translations 300→0 for an empty query.');
});

test('enabled Nara keeps the own-user projection, status normalization and error signal', async () => {
  for (const ticketError of [false, true]) {
    const x = fixture({ticketError});
    await x.render(true);
    const ticket = x.calls.find(call => call.table === 'support_tickets');
    assert.equal(ticket.columns, 'id,status');
    assert.deepEqual(ticket.filters, [['user_id', 'member-a']]);
    assert.deepEqual(ticket.order, ['updated_at', {ascending: false}]);
    assert.equal(ticket.limit, 3);
    assert.equal(x.nara[0].ticketStatusesUnavailable, ticketError);
    assert.equal(x.nara[0].ticketStatuses.length, ticketError ? 0 : 1);
    assert.ok(!JSON.stringify(x.nara[0]).includes('PRIVATE_SUBJECT'));
  }
});

test('anonymous Nara never queries tickets and translated FAQ searches still match', async () => {
  const x = fixture({user: null});
  const html = await x.render(true, 'billing');
  assert.equal(x.calls.length, 1);
  assert.equal(x.nara[0].userId, null);
  assert.deepEqual(x.nara[0].ticketStatuses, []);
  assert.ok(html.includes('Pregunta 2'));
  assert.ok(!html.includes('Pregunta 3'));
  assert.equal(x.translations(), 300);
});
