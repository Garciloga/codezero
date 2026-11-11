import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {loadTs} from './helpers/load-typescript.mjs';
import {filterNaraApprovedFaqs} from '../lib/nara-knowledge-gate.mjs';
import {normalizeNaraTicketStatuses} from '../lib/nara-ticket-status.mjs';

function fixture({user = {id: 'member-a'}, ticketError = false} = {}) {
  const calls = [], nara = [];
  let translations = 0;
  const faqs = Array.from({length: 100}, (_, index) => ({id: index + 1, slug: `fixture-${index}`,
    question: `Pregunta ${index}`, answer: `Respuesta ${index}`, category: 'Cuenta y acceso', keywords: []}));
  const client = {from(table) {
    const call = {table, filters: []}; calls.push(call);
    const query = {
      select(columns) {call.columns = columns; return this;},
      eq(column, value) {call.filters.push([column, value]); return this;},
      order(column, options) {call.order = [column, options]; return this;},
      limit(count) {call.limit = count; return this;},
      then(resolve, reject) {return Promise.resolve(table === 'support_faqs' ? {data: faqs, error: null} :
        {data: ticketError ? null : [{id: 17, status: 'waiting_user', subject: 'PRIVATE_SUBJECT'}],
          error: ticketError ? {message: 'controlled failure'} : null}).then(resolve, reject);},
    };
    return query;
  }};
  const link = ({children, ...props}) => React.createElement('a', props, children);
  const page = loadTs('app/help/page.tsx', {
    '../components/public-header': () => null,
    '../../lib/localization/metadata': {translatedMetadata: value => value},
    '../../lib/public-metadata': {publicMetadata: () => ({})},
    '../../lib/localization/server': {serverTranslator: async () => value => {
      translations++; return value === 'Respuesta 2' ? 'Billing support' : value;
    }, localeContext: async () => ({locale: 'es'})},
    '../components/localization/server': ({children}) => children,
    '../components/public-link': link,
    '../components/nara-assistant': props => {nara.push(props); return React.createElement('div', {'data-nara': true});},
    '../../lib/nara-career/router': {naraCareerEnabled: () => false},
    '../../lib/localization/nara-career': {naraCareerCopy: () => ({})},
    '../../lib/nara-knowledge-gate.mjs': {filterNaraApprovedFaqs},
    '../../lib/nara-ticket-status.mjs': {normalizeNaraTicketStatuses},
    '../../lib/nara-verified-support-topics.mjs': {getNaraVerifiedSupportTopics: () => []},
    '../../lib/supabase-server': {createServerSupabase: async () => client, getServerUser: async () => ({data: {user}})},
    '../design-system/tokens.css': {}, '../design-system/public-components.css': {},
  }).default;
  return {calls, nara, translations: () => translations, render: async (enabled, q = '') => {
    const previous = process.env.NEXT_PUBLIC_NARA_02_ENABLED;
    process.env.NEXT_PUBLIC_NARA_02_ENABLED = enabled ? 'true' : 'false';
    try {return renderToStaticMarkup(await page({searchParams: Promise.resolve({q})}));}
    finally {
      if (previous === undefined) delete process.env.NEXT_PUBLIC_NARA_02_ENABLED;
      else process.env.NEXT_PUBLIC_NARA_02_ENABLED = previous;
    }
  }};
}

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
