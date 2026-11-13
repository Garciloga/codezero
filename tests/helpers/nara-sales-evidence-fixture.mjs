import assert from 'node:assert/strict';
import {createClient} from '@supabase/supabase-js';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {loadTs} from './load-typescript.mjs';
export const evidenceId = n => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');
export const accountId = evidenceId(900001), otherAccountId = evidenceId(900002);
export const targetMetadata = {contact_email: 'person@fixture.example', department: 'Dirección general', source_url: 'https://example.com/research'};

/** Actual page and Supabase SDK; only auth and the HTTP transport are mocked. */
export function naraSalesEvidenceFixture({file = 'app/admin/nara-sales/page.tsx', entries = 1201,
  apiCap = 1000, targetAt = entries, notes, failLater = false, archiveError = false,
  countOverride = n => n, mutate = rows => rows, hold = async () => {}} = {}) {
  const requests = [], transferred = [];
  const accounts = [{id: accountId, name: 'Synthetic company', stage: 'lead', source: 'outbound', next_step: null,
    crm_contacts: [{id: evidenceId(900003), full_name: 'Synthetic person', email: targetMetadata.contact_email, phone: null}]}];
  const data = notes ?? Array.from({length: entries}, (_, i) => ({id: evidenceId(i + 1), account_id: accountId,
    created_at: new Date(Date.UTC(2026,10,12) - i * 1000).toISOString(), metadata: i + 1 === targetAt ? {...targetMetadata} : {}}));
  const client = createClient('https://example.supabase.co', 'validation-placeholder', {
    auth: {persistSession: false, autoRefreshToken: false}, global: {fetch: async (input, options) => {
      const url = new URL(String(input)), q = url.searchParams, table = url.pathname.split('/').at(-1);
      assert.equal(options.method, 'GET'); requests.push(url); await hold(url);
      const withCount=rows=>Response.json(rows,{headers:new Headers(options.headers).get('prefer')?.includes('count=exact')?{'Content-Range':rows.length?`0-${rows.length-1}/${rows.length}`:'*/0'}:{}});
      if (table === 'crm_accounts') {assert.equal(q.get('source'), 'eq.outbound'); return withCount(accounts);}
      if (table === 'crm_outbound_account_archives') return archiveError
        ? Response.json({message:'synthetic archive unavailable'},{status:400}) : withCount([]);
      assert.equal(table, 'crm_activities'); assert.equal(q.get('account_id'), 'in.(' + accountId + ')');
      const from = Number(q.get('offset') ?? 0), requested = Number(q.get('limit'));
      if (from > 0 && failLater) return Response.json({message: 'synthetic unavailable'}, {status: 503});
      let rows = data.filter(row => row.account_id === accountId);
      const total = rows.length, order = q.get('order').split(',').map(s => s.split('.'));
      rows = [...rows].sort((a,b) => {for (const [key,direction] of order) {
        if (a[key] !== b[key]) return (a[key] > b[key] ? 1 : -1) * (direction === 'asc' ? 1 : -1);
      } return 0;});
      rows = mutate(rows.slice(from, from + Math.min(requested, apiCap)), url);
      const columns = q.get('select').split(',');
      assert.ok(columns.every(c => ['id','account_id','metadata'].includes(c)));
      const count = countOverride(total, url), wantsCount = Boolean(new Headers(options.headers).get('prefer')?.includes('count=exact'));
      transferred.push({rows: rows.length, from, wantsCount});
      return Response.json(rows.map(row => Object.fromEntries(columns.map(c => [c,row[c]]))), {
        headers: wantsCount && count !== null ? {'Content-Range': rows.length ? `${from}-${from + rows.length - 1}/${count}` : `*/${count}`} : {},
      });
    }},
  });
  const Page = loadTs(file, {
    'next/link': ({children,prefetch,...props}) => createElement('a',props,children),
    'next/navigation': {notFound: () => {throw Error('NOT_FOUND');}}, './nara-sales.css': {},
    '../../../lib/admin': {createAdminSupabase: () => client},
    '../../../lib/operations-server': {operationsStaff: async () => ({user:{id:evidenceId(900004)},profile:{role:'owner'}})},
    '../../../lib/support-session': {supportSession: async () => false},
    '../../../lib/nara/sales/contact-role-suggestions': loadTs('lib/nara/sales/contact-role-suggestions.ts'),
    '../../../lib/nara/sales/review-queue': loadTs('lib/nara/sales/review-queue.ts'),
  }).default;
  return {requests,transferred,render: async () => renderToStaticMarkup(await Page({searchParams:Promise.resolve({})}))};
}
