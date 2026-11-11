import {join} from 'node:path';
import * as matrix from '../../lib/competency-matrix.ts';
import {loadTs} from './load-typescript.mjs';
import {loaderQueryFixture} from './loader-query-fixture.mjs';
export const org = '11111111-1111-4111-8111-111111111111';
export const actor = '22222222-2222-4222-8222-222222222222';
export const subject = '33333333-3333-4333-8333-333333333333';
export const now = new Date('2026-11-11T12:00:00Z');
const path = (file, baseline) => join(baseline ? process.env.GARCILOGA_EMPLOYEE_READER_BASELINE_ROOT : '.', file);

export function trainingReaderFixture({baseline = false, personal = false, evidenceRows = 3, profileRows = 2,
  errorTable = null, wait = async () => {}} = {}) {
  const userId = personal ? actor : subject, organizationId = personal ? null : org;
  const keys = Object.keys(matrix.COMPETENCIES); let derivations = 0;
  const rows = {
    organization_memberships: [actor, subject].map(user_id => ({organization_id: org, user_id, active: true, learning_position_key: 'customer_success'})),
    organizations: [{id: org, active: true}], profiles: [{id: actor, learning_position_key: 'customer_success'}],
    learning_evidence_history: Array.from({length: evidenceRows}, (_, i) => ({id: `e-${String(i).padStart(5, '0')}`, user_id: userId, organization_id: organizationId,
      activity_key: `case-${i}`, independent_key: `case-${i}`, kind: 'deliverable', competency_scores: {communication: 3}, assistance: 'independent', review_source: 'manager', observed_at: '2026-10-01T12:00:00Z', critical_errors: []})),
    learning_job_profiles: Array.from({length: profileRows}, (_, i) => ({position_key: 'customer_success', version: i + 1,
      weights: Object.fromEntries(keys.map(k => [k, 'high'])), expected: Object.fromEntries(keys.map(k => [k, 3]))})),
  };
  const x = loaderQueryFixture(rows, {errorTable, wait});
  const instrumented = {...matrix, competencyProfile(...args) {derivations++; return matrix.competencyProfile(...args);}};
  const view = loadTs(path('lib/detroid/competency-view.ts', baseline), {'../competency-matrix.ts': instrumented});
  const reader = loadTs(path('lib/role-training-reader.ts', baseline), {
    './competency-matrix.ts': instrumented, './detroid/competency-view.ts': view,
    './workspace-pages.ts': loadTs('lib/workspace-pages.ts'),
  });
  const session = {user: {id: actor}, profile: {}, supabase: x.client};
  return {...x, rows, derivations: () => derivations, render: async () => {
    const result = await reader.readTrainingPerson(session, userId, organizationId, now);
    if (!result) return result;
    if (result.session !== session) throw Error('SESSION_NOT_PRESERVED');
    const {session: _session, ...snapshot} = result;
    return snapshot;
  }};
}

export function performanceDossierFixture({baseline = false, workspace = true, role = 'manager', active = true,
  wrongOrganization = false, noCycles = false, noPlans = false, errorTable = null, wait = async () => {}} = {}) {
  const rows = {
    perf_review_cycles: noCycles ? [] : [{id: 'cycle-a', organization_id: org, name: 'Cierre', ends_on: '2026-12-31', state: 'open'}],
    perf_development_plans: noPlans ? [] : [{id: 'plan-a', organization_id: org, subject_id: subject, objective: 'Práctica supervisada', state: 'active', created_at: '2026-11-01', due_on: '2026-12-31'}],
    perf_reviews: [{id: 'self-a', organization_id: org, cycle_id: 'cycle-a', subject_id: subject, kind: 'self', state: 'submitted'},
      {id: 'manager-a', organization_id: org, cycle_id: 'cycle-a', subject_id: subject, kind: 'manager', state: 'submitted'},
      {id: 'private-peer', organization_id: org, cycle_id: 'cycle-a', subject_id: subject, kind: 'peer', state: 'submitted'}],
    perf_plan_key_results: [{id: 'result-a', organization_id: org, plan_id: 'plan-a', description: 'Objetivo', start_value: 0, current_value: 5, target_value: 10, unit: '%'}],
  };
  const x = loaderQueryFixture(rows, {errorTable, wait});
  x.client.rpc = async (name, args) => {
    const query = {table: name, args}; x.calls.push(query); await wait(query);
    if (name !== 'perf_skills_gap') throw Error('UNEXPECTED_RPC');
    return name === errorTable ? {data: null, error: {message: 'fixture unavailable'}} : {data: [
      {competency_key: 'planning', required_level: 4, current_level: 3, gap: 1, peer_count: 6, peer_score: 3.2},
    ], error: null};
  };
  const reader = loadTs(path('lib/enterprise-performance-dossier-server.ts', baseline), {
    './workspace-sandbox': {workspaceEnabled: () => workspace},
    './enterprise-performance-dossier': loadTs('lib/enterprise-performance-dossier.ts'),
  });
  const session = {supabase: x.client, organization: {id: wrongOrganization ? subject : org}, own: {role}, people: [{user_id: subject, active}], user: {id: actor}};
  return {...x, render: () => reader.loadEnterprisePerformanceDossier(session, org, subject)};
}
