import {renderToStaticMarkup} from 'react-dom/server';
import {loadTs} from './load-typescript.mjs';

export const org = 'fixture-org', actor = 'fixture-manager';
export function attendanceTeamFixture({pageFile = 'app/asistencia/equipo/page.tsx', authorized = true,
  isAdmin = true, canEdit = true, errorTable, noPeriods = false, wait = async () => {}} = {}) {
  const calls = [], events = [];
  let round = 0, queued = [], scheduled = false;
  function execute(query) {
    query.round = round + 1; calls.push(query);
    return new Promise((resolve, reject) => {
      queued.push({query, resolve, reject});
      if (!scheduled) {
        scheduled = true;
        setImmediate(() => {
          scheduled = false; round++;
          const batch = queued; queued = [];
          for (const job of batch) Promise.resolve(wait(job.query)).then(() => job.resolve(result(job.query)), job.reject);
        });
      }
    });
  }
  function result(q) {
    const employee = {id: 'employee-a', display_name: 'Persona', employee_number: '001'};
    const data = {
      tt_organization_settings: {week_starts_on: 1},
      tt_approval_settings: {weekly_overtime_limit_minutes: 540, warning_percent: 80},
      tt_employees: [employee], tt_overtime_requests: [], tt_overtime_inbox: [],
      tt_work_sessions: [{id: 'session-a', employee_id: employee.id, state: 'WORKING', clock_in_utc: '2026-11-12T12:00:00Z'}],
      tt_attendance_exceptions: [], tt_correction_requests: [], tt_open_shifts: [], tt_hr_tickets: [],
      tt_payroll_periods: noPeriods ? [] : [{id: 'period-a', starts_on: '2026-11-01', ends_on: '2026-11-15', status: 'OPEN', export_sha256: null}],
      tt_employee_period_signoffs: [{employee_id: employee.id, status: 'PENDING'}],
      tt_calculated_timecards: [{id: 'card-a', employee_id: employee.id, work_date_local: '2026-11-12', worked_minutes: 480, overtime_minutes: 30}],
    };
    return q.table === errorTable ? {data: null, error: {message: 'fixture error'}} : {
      data: data[q.table], error: null,
      count: q.filters?.some(f => f[0] === 'select' && f[2]?.count === 'exact') ? data[q.table].length : null,
    };
  }
  function client(scope) {
    return {
      from(table) {
        const q = {scope, table, filters: []};
        const builder = {then(resolve, reject) {return execute(q).then(resolve, reject);}};
        for (const method of ['select', 'eq', 'neq', 'in', 'gte', 'lt', 'order', 'limit', 'maybeSingle']) {
          builder[method] = (...args) => {q.filters.push([method, ...args]); return builder;};
        }
        return builder;
      },
      rpc(table, args) {return {then(resolve, reject) {return execute({scope, table, args}).then(resolve, reject);}};},
    };
  }
  const admin = client('admin'), session = client('session');
  const metrics = loadTs('lib/time-tracking/overtime-metrics.ts', {
    '../leave/engine': {dateInZone: () => '2026-11-12'},
    './server': {weekStartOf: () => '2026-11-09'},
  }).loadOvertimeMetrics;
  const component = label => props => {
    events.push({label, props}); return null;
  };
  const Page = loadTs(pageFile, {
    'next/link': ({children}) => children,
    'next/navigation': {notFound() {throw Error('NOT_FOUND');}},
    '../../../lib/admin': {createAdminSupabase() {events.push({label: 'admin'}); return admin;}},
    '../../../lib/time-tracking/page-context': {
      asistenciaContext: async () => authorized ? {supabase: session, organizationId: org, organizationName: 'Empresa',
        userId: actor, employeeId: 'manager-employee', isManager: true, canViewTimeTracking: true,
        isAdmin, canEditTimeTracking: canEdit, timeZone: 'America/Mexico_City'} : null,
      ttDateTime: x => x, ttTime: x => x, SESSION_STATE_LABEL: {}, CORRECTION_REASON_LABEL: {},
      EXCEPTION_LABEL: {}, OPEN_SHIFT_REASON_LABEL: {}, PUNCH_LABEL: {},
    },
    '../../../lib/time-tracking/overtime-metrics': {loadOvertimeMetrics: metrics},
    './overtime-inbox': {OvertimeInbox: component('overtime')},
    './presence-review-inbox': {PresenceReviewInbox: component('presence')},
    '../sign-period': {SignPeriod: component('sign')},
    './board': Object.fromEntries(['CorrectionReview', 'ExceptionsBoard', 'PeriodForm', 'PeriodLock'].map(name => [name, component(name)])),
    '../asistencia.module.css': {},
  }).default;
  return {calls, events, rounds: () => round, render: async () => renderToStaticMarkup(await Page({searchParams: Promise.resolve({empresa: org})}))};
}
