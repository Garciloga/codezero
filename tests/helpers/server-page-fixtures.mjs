import {join} from 'node:path';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {loadTs} from './load-typescript.mjs';
import {pageQueryFixture} from './page-query-fixture.mjs';
export const org = '11111111-1111-4111-8111-111111111111';
export const member = '22222222-2222-4222-8222-222222222222';
const actor = '33333333-3333-4333-8333-333333333333';
const styles = new Proxy({}, {get: (_target, key) => key==='__esModule'?false:String(key)});
const link = ({children, prefetch, ...props}) => React.createElement('a', props, children);
const throwNotFound = () => {throw Error('NOT_FOUND');};
function page(path, mocks, baseline) {
  const root = baseline ? process.env.GARCILOGA_PAGE_BASELINE_ROOT : '.';
  if (!root) throw Error('Set GARCILOGA_PAGE_BASELINE_ROOT to an isolated baseline checkout');
  return loadTs(join(root,path), mocks).default;
}
export function settingsFixture(t, {baseline = false, isAdmin = false, canEdit = true, wait = async () => {}} = {}) {
  const x = pageQueryFixture({
    tt_organization_settings: [{organization_id: org, default_timezone: 'America/Mexico_City', currency: 'MXN'}],
    tt_branches: [{id: 'branch', organization_id: org, name: 'Sucursal', active: true}],
    tt_employees: [{id: member, organization_id: org, display_name: 'Persona', active: true}],
  }, {wait});
  const actionNames = ['addHoliday', 'assignPolicy', 'saveBranch', 'saveCalendar', 'saveEmployee', 'saveGeofence', 'savePolicy', 'saveProject', 'saveSettings', 'saveShift'];
  const actions = Object.fromEntries(actionNames.map(name => [name, () => {}]));
  const forms = {ActionForm: ({children}) => React.createElement('div', null, children),
    CancelShift: () => null, LevelTarget: () => null, RemoveAssignment: () => null, ToggleActive: () => null};
  const render = page('app/asistencia/configuracion/page.tsx', {
    'next/link': link, 'next/navigation': {notFound: throwNotFound},
    '../../../lib/admin': {createAdminSupabase: () => x.client},
    './presence-settings': {PresenceShieldSettings: ({organizationId}) => React.createElement('span', {'data-presence-settings': organizationId})},
    './overtime-approval-settings': {OvertimeApprovalSettings: ({organizationId,initial}) => React.createElement('span', {'data-approval-settings': organizationId})},
    '../../../lib/time-tracking/page-context': {asistenciaContext: async () => ({supabase: x.client,
      organizationId: org, organizationName: 'Empresa', isManager: true, isAdmin, canEditTimeTracking: canEdit})},
    '../../../lib/time-tracking/policy': loadTs('lib/time-tracking/policy.ts'),
    '../../../lib/time-tracking/policy-form': loadTs('lib/time-tracking/policy-form.ts'),
    './actions': actions, './forms': forms, '../asistencia.module.css': styles,
  }, baseline, t);
  return {...x, render: async () => renderToStaticMarkup(await render({searchParams: Promise.resolve({empresa: org})}))};
}


export function attendanceFixture(t, {baseline = false, periods = true, cap = Infinity, windowEnd = null, wait = async () => {}} = {}) {
  const signoffs = Array.from({length: 1200}, (_, i) => ({employee_id: member, period_id: `closed-${i}`, status: 'EMPLOYEE_SIGNED'}));
  signoffs.push({employee_id: member, period_id: 'open-a', status: 'EMPLOYEE_SIGNED'}, {employee_id: member, period_id: 'open-b', status: 'SUPERVISOR_APPROVED'});
  const x = pageQueryFixture({
    tt_employees: [{id: member, organization_id: org, user_id: actor, hired_on: '2025-01-01'}],
    tt_payroll_periods: periods ? ['open-a', 'open-b'].map(id => ({id, organization_id: org, starts_on: '2026-11-01', ends_on: '2026-11-15', status: 'OPEN'})) : [],
    tt_employee_period_signoffs: signoffs,
  }, {cap,wait});
  const signed = [], overtime = [];
  const ctx = {supabase: x.client, organizationId: org, organizationName: 'Empresa', userId: actor,
    employeeId: member, isManager: false, canViewTimeTracking: true, canEditTimeTracking: true, timeZone: 'America/Mexico_City'};
  const labels = {BUCKET_LABEL: {}, EXCEPTION_LABEL: {}, PUNCH_LABEL: {}, SESSION_STATE_LABEL: {},
    fmtMinutes: String, ttDateTime: String, asistenciaContext: async () => ctx};
  const render = page('app/asistencia/page.tsx', {
    'next/link': link, 'next/navigation': {notFound: throwNotFound}, '../../lib/admin': {createAdminSupabase: () => x.client},
    '../../lib/hr/employment-window-server': {readEmploymentGuard: async () => ({firstStart: '2025-01-01', covers: date => !windowEnd || date <= windowEnd,
      windows: [{start: '2025-01-01', end: windowEnd}]})},
    '../../lib/leave/engine': {dateInZone: () => '2026-11-11'}, '../../lib/time-tracking/page-context': labels,
    './checada': {Checada: () => null}, './correction-form': {CorrectionForm: () => null},
    './sign-period': {SignPeriod: props => {signed.push(props); return React.createElement('span', {'data-status': props.status});}},
    './overtime-request': {OvertimeRequest: props => {overtime.push(props); return React.createElement('span', {'data-overtime': props.organizationId});}},
    './asistencia.module.css': styles,
  }, baseline, t);
  return {...x, signed, overtime, render: async () => renderToStaticMarkup(await render({searchParams: Promise.resolve({empresa: org})}))};
}


export function personFixture(t, {baseline = false, preview = true, training = true, denied = false, role = 'admin', direct = false, explicitGrant = false, wait = async () => {}} = {}) {
  const subject = {user_id: member, display_name: 'Persona', job_title: 'Puesto', reports_to: direct ? actor : 'another-manager',
    competencies: [], total: 4, completed: 2, active: true};
  const rows = {
    organization_team_members: explicitGrant ? [{organization_id: org, user_id: member, team_id: 'team'}] : [],
    organization_team_grants: explicitGrant ? [{organization_id: org, user_id: actor, team_id: 'team', can_view: true}] : [],
    organization_teams: [{id: 'team', name: 'Equipo', organization_id: org}],
    organization_course_decision_drafts: [{id: 'decision', assignment_id: 'assignment', organization_id: org, user_id: member, status: 'submitted'}],
    organization_course_assignment_drafts: [{id: 'assignment', course_key: 'course', organization_id: org, user_id: member}],
    organization_course_practice_drafts: Array.from({length: 5}, (_, i) => ({assignment_id: 'assignment', course_key: 'course', version: 1,
      unit_id: 'unit', practice_id: `practice-${i}`, organization_id: org, user_id: member, status: 'submitted'})),
    draft_course_units: [{course_key: 'course', version: 1, unit_id: 'unit', title: 'Unidad', practices: []}],
    draft_course_unit_keys: [{course_key: 'course', version: 1, unit_id: 'unit', instructor: 'Guía'}],
    learning_assignments: [{organization_id: org, user_id: member, activity_type: 'route_unit'}],
  };
  const x = pageQueryFixture(rows, {wait});
  const loaderCalls = [], childProps = {};
  const session = {people: [subject], own: {role: denied ? 'manager' : role}, user: {id: actor}, supabase: x.client};
  const capture = name => props => {childProps[name] = props; return React.createElement('div', {'data-module': name});};
  const mocks = {
    'next/link': link, 'next/navigation': {redirect: () => {throw Error('REDIRECT');}},
    'lucide-react': Object.fromEntries(['ShieldCheck', 'ArrowRight', 'BriefcaseBusiness', 'BookOpenCheck', 'FileText', 'CheckCircle2', 'Target', 'UsersRound'].map(name => [name, () => null])),
    './employee-profile-360.module.css': styles,
    '../../../../../lib/organization-server': {requireOrganization: async () => session},
    '../../../../components/localization/server': ({children}) => children,
    '../../../../components/enterprise/person-card': {__esModule: true, default: capture('person'), SkillBars: capture('skills')},
    '../../../../../lib/admin': {createAdminSupabase: () => {loaderCalls.push('admin'); return x.client;}},
    '../../../../../lib/draft-course-assignment-policy': {draftCoursesActive: () => preview},
    '../../../../../lib/career-role-workflows': {ROLE_WORKFLOWS: {}},
    '../../../../../lib/role-training-server': {roleTrainingEnabled: () => training, trainingPerson: async () => {
      loaderCalls.push('training'); await wait({table: 'training'}); return {profiles: [], profile: null, summary: {}, evidence: []};
    }},
    '../../../../../lib/enterprise-person-dossier-server': {loadEnterprisePersonDossier: async () => {
      loaderCalls.push('dossier'); await wait({table: 'dossier'}); return null;
    }},
    '../../../../../lib/enterprise-performance-dossier-server': {loadEnterprisePerformanceDossier: async () => {
      loaderCalls.push('performance'); await wait({table: 'performance'}); return null;
    }},
  };
  for (const name of ['development-plan', 'enterprise/competency-panel', 'enterprise/reinforcement-panel', 'enterprise/draft-course-assignment',
    'enterprise/draft-decision-review', 'enterprise/draft-unit-review', 'enterprise/enterprise-person-dossier', 'enterprise/enterprise-performance-dossier']) {
    mocks['../../../../components/' + name] = capture(name);
  }
  const render = page('app/teams/[organizationId]/person/[userId]/page.tsx', mocks, baseline, t);
  return {...x, loaderCalls, childProps, render: async () => renderToStaticMarkup(await render({params: Promise.resolve({organizationId: org, userId: member})}))};
}

