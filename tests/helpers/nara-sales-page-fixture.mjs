import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {loadTs} from './load-typescript.mjs';
import {loaderQueryFixture} from './loader-query-fixture.mjs';

const id = n => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');
export function naraSalesPageFixture({file = 'app/admin/nara-sales/page.tsx', accounts = 201, archives = 401,
  role = 'owner', staff = true, support = false, errorTable = null, hold = async () => {}} = {}) {
  const people = Array.from({length: accounts}, (_, i) => ({id: id(i + 1), name: 'Synthetic company ' + String(i).padStart(4, '0'),
    stage: i % 2 ? 'lead' : 'qualified', source: 'outbound', next_step: 'Review only', created_at: '2026-11-01T00:00:00Z',
    crm_contacts: [{id: id(i + 100001), full_name: [2,3].includes(i % 5) ? null : 'Synthetic person ' + i,
      email: ['direccion','operaciones','rh','info','persona'][i % 5] + '@fixture' + i + '.example', phone: null}]}));
  const notes = people.flatMap((a, i) => [
    {id: id(i * 2 + 200001), account_id: a.id, created_at: '2026-11-11T00:00:00Z', metadata: {contact_email: a.crm_contacts[0].email,
      department: ['Dirección general','Operaciones','Recursos humanos',null,'Formación'][i % 5], source_url: 'https://example.com/research'}},
    {id: id(i * 2 + 200002), account_id: a.id, created_at: '2025-01-01T00:00:00Z', metadata: {contact_email: a.crm_contacts[0].email, department: 'Logística'}},
  ]);
  const archived = Array.from({length: archives}, (_, i) => ({account_id: id(i < 10 ? i * 2 + 1 : 10000 + i)}));
  const pending = [], stats = {rounds: 0, admins: 0}, events = [];
  let scheduled = false;
  const wait = query => {
    query.round = stats.rounds + 1;
    return new Promise(resolve => {
      pending.push(resolve);
      if (!scheduled) {
        scheduled = true;
        setImmediate(() => {stats.rounds++; scheduled = false; pending.splice(0).forEach(done => done());});
      }
    }).then(() => hold(query));
  };
  const x = loaderQueryFixture({crm_accounts: [...people, {id: id(900001), name: 'Inbound excluded', source: 'web', crm_contacts: []}],
    crm_outbound_account_archives: archived, crm_activities: notes}, {wait, errorTable});
  const Page = loadTs(file, {
    'next/link': ({children, prefetch, ...props}) => createElement('a', props, children),
    'next/navigation': {notFound: () => {throw Error('NOT_FOUND');}}, './nara-sales.css': {},
    '../../../lib/admin': {createAdminSupabase: () => {stats.admins++; events.push('admin'); return x.client;}},
    '../../../lib/operations-server': {operationsStaff: async () => {events.push('staff'); return staff ? {user: {id: id(999999)}, profile: {role}} : null;}},
    '../../../lib/support-session': {supportSession: async () => {events.push('support'); return support;}},
    '../../../lib/nara/sales/contact-role-suggestions': loadTs('lib/nara/sales/contact-role-suggestions.ts'),
    '../../../lib/nara/sales/review-queue': loadTs('lib/nara/sales/review-queue.ts'),
  }).default;
  return {...x, stats, events, render: async (params = {}) => renderToStaticMarkup(await Page({searchParams: Promise.resolve(params)}))};
}
