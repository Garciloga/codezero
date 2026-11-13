import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {join} from 'node:path';
import {loadTs} from './load-typescript.mjs';
import {loaderQueryFixture} from './loader-query-fixture.mjs';
export const org = '11111111-1111-4111-8111-111111111111';
export const user = '22222222-2222-4222-8222-222222222222';
const activity = {key: 'common-a', route: 'common', title: 'Práctica común', level: 0, hours: 1, kind: 'exercise',
  competencies: [], decisions: [], rubric: [], optionalPractice: [], sourceUrls: [], lesson: 'Lección', task: 'Tarea', example: 'Ejemplo'};
export function trainingFixture({baseline = false, enabled = true, authenticated = true, member = true,
  person = true, lock = false, assigned = false, personal = false, diploma = true, reviewRows = 1,
  errorTable = null, params = {}, wait = async () => {}, submissionRows = 1, projectSubmissions = false} = {}) {
  const props = {}, events = [], transferredSubmissions = [];
  const rows = {
    organization_memberships: member ? [{organization_id: org, user_id: user, active: true, role: 'learner', learning_position_key: 'customer_success'}] : [],
    certificates: [{id: 'diploma-a', title: 'Diploma registrado', issued_at: '2026-11-11', user_id: user, certificate_type: 'customer-success-v2'}],
    learning_assignments: [{organization_id: org, user_id: user, activity_type: 'route_unit', activity_key: 'common-a'}],
    learning_practice_submissions: [...Array.from({length: submissionRows}, (_, i) => ({id: `44444444-4444-4444-8444-${String(i).padStart(12, '0')}`, activity_id: 17, user_id: user, created_at: '2026-11-11T12:00:00.000Z'})),
      {id: 'foreign-submission', activity_id: 18, user_id: '33333333-3333-4333-8333-333333333333', created_at: '2026-11-12T12:00:00.000Z'}],
    learning_project_review_runs: Array.from({length: reviewRows}, (_, i) => ({submission_id: `s-${String(i).padStart(4,'0')}`, learner_id: user, organization_id: org, created_at: '2026-11-11'})),
    learning_project_review_votes: Array.from({length: reviewRows}, (_, i) => ({id: `v-${String(i).padStart(4,'0')}`, submission_id: `s-${i}`, learner_id: user, organization_id: org, observed_at: '2026-11-11'})),
  };
  const x = loaderQueryFixture(rows, {errorTable, wait, observe(row, table) {
    if (!projectSubmissions || table !== 'learning_practice_submissions') return row;
    const columns = x.calls.findLast(q => q.table === table).columns.split(',');
    const projected = Object.fromEntries(columns.map(column => [column, row[column]]));
    transferredSubmissions.push(projected); return projected;
  }});
  const capture = name => p => {props[name] = p; return React.createElement('span', {'data-module': name});};
  const Page = loadTs(join(baseline ? process.env.GARCILOGA_TRAINING_BASELINE_ROOT : '.', 'app/role-training/page.tsx'), {
    'next/navigation': {notFound: () => {throw Error('NOT_FOUND');}, redirect: url => {throw Error(`REDIRECT:${url}`);}},
    'node:crypto': {randomUUID: () => 'fixture-form-id'},
    'next/link': ({children, prefetch, ...p}) => React.createElement('a', p, children),
    '../../lib/weekly-cases': {publishedWeeklyCases: () => []},
    '../components/orbit-milestone-feedback': capture('milestone'),
    '../../lib/workplace-practice-content': {INTEGRATION_FIXTURES: {}},
    '../../lib/mixed-role-server': {mixedReleaseEnabled: async () => false},
    '../components/localization/server': ({children}) => children,
    '../../lib/localization/server': {localeContext: async () => ({locale: 'es'}), serverTranslator: async () => text => text},
    '../../lib/localization/shared': {LANGUAGE_TAGS: {es: 'es-MX'}},
    '../../lib/tool-labs': {toolLabsEnabled: () => true},
    '../../lib/role-training-server': {roleTrainingEnabled: () => enabled, roleTrainingSession: async () => authenticated ? {user: {id: user}, profile: {}, supabase: x.client} : null,
      trainingPerson: async () => {events.push('person'); await wait({table: 'person'}); return person ? {profile: {position_key: 'customer_success'}, profiles: [], evidence: []} : null;}},
    '../../lib/customer-success-course': {hasCustomerSuccessCourse: () => true},
    '../../lib/professional-route-content': {PROFESSIONAL_ROUTES: [], PROFESSIONAL_ACTIVITIES: []},
    '../../lib/role-training-content': {TRAINING_UNITS: [activity], TRAINING_EXTRAS: [], TRAINING_NOTICE: 'Práctica simulada', FARO_DATA: [], TECHNICAL_BORROWING: []},
    '../../lib/competency-matrix': {COMPETENCIES: {}}, '../../lib/localization/advanced-assessment': {advancedCopyFor: () => ({heading: 'Decisiones'})},
    '../../lib/career-role-workflows': {ROLE_WORKFLOWS: {}}, '../../lib/workspace-sandbox': {isUuid: value => /^[\da-f-]{36}$/i.test(value)},
    '../../lib/p0/assigned-position-access.mjs': {assignedPositionAccess: () => ({authorized: assigned})},
    '../../lib/p0/position-lock-server': {positionLockEnabled: () => lock},
    '../components/enterprise/project-review-progress': capture('reviews'),
    '../../lib/workspace-pages': loadTs('lib/workspace-pages.ts'),
    '../components/enterprise/competency-panel': capture('competencies'), '../components/draft-autosave': capture('autosave'),
    '../components/enterprise/reinforcement-panel': capture('reinforcement'),
  }).default;
  return {...x, props, events, transferredSubmissions, render: async () => renderToStaticMarkup(await Page({searchParams: Promise.resolve({
    ...(personal ? {} : {organization_id: org}), ...(diploma ? {result: 'diploma'} : {}), ...params,
  })}))};
}
