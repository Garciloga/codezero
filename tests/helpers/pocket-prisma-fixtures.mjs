import {join} from 'node:path';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {loadTs} from './load-typescript.mjs';
import {loaderQueryFixture} from './loader-query-fixture.mjs';

export const org = '11111111-1111-4111-8111-111111111111';
export const uid = n => `22222222-2222-4222-8222-${String(n).padStart(12, '0')}`;
const source = (file, baseline) => join(baseline ? process.env.GARCILOGA_LOADER_BASELINE_ROOT : '.', file);
const access = {paidTimeTracking: true, canViewTimeTracking: true, canViewTimeOff: true, canRequestTimeOff: false, canManageTimeOff: false};
export function pocketFixture({baseline = false, paused = false, authenticated = true, active = true,
  evidence = true, noSubmissions = false, errorTable = null, wait = async () => {}} = {}) {
  const events = [], props = {};
  const x = loaderQueryFixture({
    private_practice_progress: [{user_id: uid(1), progress: {role: 'cs', passed: ['guide']}}],
    learning_practice_submissions: noSubmissions ? [] : [
      {id: 'submission-a', user_id: uid(1), created_at: '2026-11-10', learning_activity_catalog: {title: 'Práctica A'}},
      {id: 'submission-b', user_id: uid(1), created_at: '2026-11-09', learning_activity_catalog: [{title: 'Práctica B'}]},
      {id: 'foreign', user_id: uid(2), created_at: '2026-11-11'},
    ],
    learning_evidence_history: [{submission_id: 'submission-a', review_source: 'manager'}, {submission_id: 'submission-b', review_source: 'self'}],
    learning_mobile_evidence: [{id: 'evidence-a', submission_id: 'submission-a', withdrawn_at: null, kind: 'image', created_at: '2026-11-10'},
      {id: 'withdrawn', submission_id: 'submission-a', withdrawn_at: '2026-11-11'}],
  }, {errorTable, wait: async q => {events.push(q.table); await wait(q);}});
  const capture = name => p => {props[name] = p; return React.createElement('span', {'data-module': name});};
  const Page = loadTs(source('app/mobile/page.tsx', baseline), {
    'node:crypto': {randomUUID: () => 'fixture-request-id'},
    'next/navigation': {redirect: url => {throw Error(`REDIRECT:${url}`);}},
    '../../lib/mobile-release': {mobileToolboxPaused: () => paused},
    '../../lib/supabase-server': {getServerUser: async () => {events.push('user'); return {data: {user: authenticated ? {id: uid(1)} : null}};}, createServerSupabase: async () => x.client},
    '../../lib/organization-server': {accountNavigation: async () => {events.push('account'); return {organization: {organization_id: org, name: 'Empresa'}, profile: {status: active ? 'active' : 'inactive', full_name: 'Persona Apellido'}};}},
    '../../lib/pocket/workforce-access': {readPocketWorkforceAccess: async id => {events.push('access'); if (id !== org) throw Error('WRONG_ORG'); await wait({table: 'access'}); return access;}},
    '../../lib/practice-progress': {validPracticeProgress: p => p.role === 'cs'},
    '../../lib/academic-microlearning': {microlearningPlan: (role, passed, count) => [{label: 'Guía', objective: role, example: passed[0], reflection: 'Reflexión', sampleId: 'sample', reason: String(count)}]},
    '../../lib/mobile-push': {mobilePushEnabled: () => true}, '../../lib/mobile-widget': {mobileWidgetEnabled: () => true},
    '../../lib/mobile-evidence': {mobileEvidenceEnabled: () => evidence}, './mobile.css': {},
    './mobile-workday': capture('workday'), './mobile-toolkit': capture('toolkit'),
    './mobile-formal-evidence': capture('evidence'), './mobile-push-settings': capture('push'), './mobile-widget-settings': capture('widget'),
  }).default;
  return {...x, events, props, render: async () => renderToStaticMarkup(await Page())};
}

export function prismaFixture({baseline = false, count = 20, perPerson = 3, denied = false,
  authenticated = true, wait = async () => {}, errorTable = null, corruptEvidence = false} = {}) {
  const members = Array.from({length: count}, (_, i) => ({userId: uid(i + 1), displayName: `Persona ${i + 1}`, role: 'learner', positionKey: i % 2 ? null : 'role-a', teamIds: ['team']}));
  const evidence = members.flatMap((m, i) => Array.from({length: perPerson}, (_, j) => ({id: `e-${i}-${j}`, user_id: m.userId, organization_id: org, observed_at: `2026-11-${String(j % 28 + 1).padStart(2, '0')}`})));
  let inspections = 0;
  const x = loaderQueryFixture({learning_evidence_history: evidence,
    learning_job_profiles: [1, 3, 2].map(version => ({position_key: 'role-a', version, weights: {}, expected: {}})),
    learning_development_plans: members.map((m, i) => ({id: `plan-${i}`, user_id: m.userId, organization_id: org, goals: [{key: 'planning', target: 3, baseline: 1}], state: 'accepted', due_at: '2026-12-01', created_at: `2026-11-${String(i % 28 + 1).padStart(2, '0')}`})),
    learning_activity_catalog: [],
  }, {wait, errorTable, observe(row, table) {
    if (table !== 'learning_evidence_history') return row;
    const owner = corruptEvidence && row.id === 'e-0-0' ? uid(99998) : row.user_id;
    const organization = corruptEvidence && row.id === 'e-0-1' ? uid(99997) : row.organization_id;
    return Object.defineProperty({...row, organization_id: organization}, 'user_id', {enumerable: true, get() {inspections++; return owner;}});
  }});
  const scopes = [];
  const latest = loadTs('lib/detroid/competency-intelligence-reader.ts', {
    '../role-training-reader.ts': {}, './position-routes.ts': {}, './competency-evolution.ts': {}, './development-plan-draft.ts': {},
  });
  const loader = loadTs(source('lib/detroid/prisma-analytics-server.ts', baseline), {
    '../workspace-server': {workspaceUser: async () => authenticated ? {user: {id: uid(99999)}, supabase: x.client} : null},
    '../admin': {createAdminSupabase: () => ({rpc: async (name, args) => {
      scopes.push({name, args}); await wait({table: 'scope'});
      return denied ? {data: null, error: {code: '42501'}} : {data: {role: 'manager', level: args.p_level, members, teams: [{id: 'team', name: 'Equipo'}]}, error: null};
    }})},
    '../workspace-pages': loadTs('lib/workspace-pages.ts'), '../role-training-reader': {},
    '../competency-matrix': {COMPETENCIES: {planning: 'Planificación'}},
    './server': {}, './competency-intelligence-reader': latest,
    './prisma-analytics': {teamAnalytics: input => input, organizationAnalytics: input => input},
    '../prisma-evolution/narrative/server': {}, './team-member-profile': {},
  });
  return {...x, members, scopes, inspections: () => inspections,
    render: () => loader.readTeamAnalytics(org), organization: () => loader.readOrganizationAnalytics(org, null)};
}

/** Each deferred wave completes together. Counts dependency stages, not elapsed ms. */
export async function waveCount(make) {
  const pending = []; let complete = false, failure, waves = 0;
  const x = make(q => new Promise(resolve => pending.push(resolve)));
  const rendering = x.render().then(value => {complete = true; return value;}, error => {failure = error; complete = true;});
  for (let i = 0; i < 100 && !complete; i++) {
    await new Promise(resolve => setImmediate(resolve));
    if (pending.length) {waves++; for (const release of pending.splice(0)) release();}
  }
  if (!complete) throw Error('Fixture did not settle within its wave budget');
  if (failure) throw failure;
  return {waves, x, result: await rendering};
}
