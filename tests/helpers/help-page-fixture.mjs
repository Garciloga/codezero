import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {loadTs} from './load-typescript.mjs';
import {filterNaraApprovedFaqs} from '../../lib/nara-knowledge-gate.mjs';
import {normalizeNaraTicketStatuses} from '../../lib/nara-ticket-status.mjs';

export function helpPageFixture({user = {id: 'member-a'}, ticketError = false,
  file='app/help/page.tsx', faqError=false, rejectSource=null, holdAuth=async()=>{}} = {}) {
  const calls = [], nara = [];
  const events=[], stats={rounds:0,auth:0};
  const pending=[];let scheduled=false;
  const wait=source=>new Promise((resolve,reject)=>{
    events.push(source);pending.push(()=>source===rejectSource?reject(Error('SYNTHETIC_UNAVAILABLE')):resolve());
    if(!scheduled){scheduled=true;setImmediate(()=>{stats.rounds++;scheduled=false;pending.splice(0).forEach(done=>done());});}
  });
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
      then(resolve, reject) {return wait(table).then(()=>table === 'support_faqs' ? {data: faqError?null:faqs, error: faqError?{message:'controlled failure'}:null} :
        {data: ticketError ? null : [{id: 17, status: 'waiting_user', subject: 'PRIVATE_SUBJECT'}],
          error: ticketError ? {message: 'controlled failure'} : null}).then(resolve, reject);},
    };
    return query;
  }};
  const link = ({children, ...props}) => React.createElement('a', props, children);
  const page = loadTs(file, {
    '../components/public-header': () => null,
    '../../lib/localization/metadata': {translatedMetadata: value => value},
    '../../lib/public-metadata': {publicMetadata: () => ({})},
    '../../lib/localization/server': {serverTranslator: async () => {await wait('translator');return value => {
      translations++; return value === 'Respuesta 2' ? 'Billing support' : value;
    };}, localeContext: async () => {await wait('locale');return {locale: 'es'};}},
    '../components/localization/server': ({children}) => children,
    '../components/public-link': link,
    '../components/nara-assistant': props => {nara.push(props); return React.createElement('div', {'data-nara': true});},
    '../../lib/nara-career/router': {naraCareerEnabled: () => false},
    '../../lib/localization/nara-career': {naraCareerCopy: () => ({})},
    '../../lib/nara-knowledge-gate.mjs': {filterNaraApprovedFaqs},
    '../../lib/nara-ticket-status.mjs': {normalizeNaraTicketStatuses},
    '../../lib/nara-verified-support-topics.mjs': {getNaraVerifiedSupportTopics: () => []},
    '../../lib/supabase-server': {createServerSupabase: async () => client, getServerUser: async () => {
      stats.auth++;await holdAuth();events.push('auth');return {data: {user}};
    }},
    '../design-system/tokens.css': {}, '../design-system/public-components.css': {},
  }).default;
  return {calls, nara, events, stats, translations: () => translations, render: async (enabled, q = '') => {
    const previous = process.env.NEXT_PUBLIC_NARA_02_ENABLED;
    process.env.NEXT_PUBLIC_NARA_02_ENABLED = enabled ? 'true' : 'false';
    try {return renderToStaticMarkup(await page({searchParams: Promise.resolve({q})}));}
    finally {
      if (previous === undefined) delete process.env.NEXT_PUBLIC_NARA_02_ENABLED;
      else process.env.NEXT_PUBLIC_NARA_02_ENABLED = previous;
    }
  }};
}
