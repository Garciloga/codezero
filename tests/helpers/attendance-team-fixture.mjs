import {renderToStaticMarkup} from 'react-dom/server';
import {loadTs} from './load-typescript.mjs';

export const org = 'fixture-org', actor = 'fixture-manager';
export function attendanceTeamFixture({pageFile = 'app/asistencia/equipo/page.tsx', authorized = true,
  isAdmin = true, canEdit = true, errorTable, noPeriods = false, wait = async () => {},
  periodCardCount = 1, periodSignoffCount = 1, lastCardEmployee = false, apiCap = 1000,
  periodPageError, missingPeriodCount = false, emptyPeriodPage = false, distinctCardEmployees = false,
  employeeCount = 1, openSessionCount = 1, directoryPageError,
  missingDirectoryCount = false, emptyDirectoryPage = false} = {}) {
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
    const employeeId = n => 'employee-' + String(n).padStart(5, '0');
    const employee = {id: employeeId(0), display_name: 'Persona', employee_number: '001'};
    const data = {
      tt_organization_settings: {week_starts_on: 1},
      tt_approval_settings: {weekly_overtime_limit_minutes: 540, warning_percent: 80},
      tt_employees: Array.from({length: employeeCount}, (_, n) => n === 0 ? employee : {id: employeeId(n), display_name: `Persona ${n}`, employee_number: String(n + 1)}), tt_overtime_requests: [], tt_overtime_inbox: [],
      tt_work_sessions: Array.from({length: openSessionCount}, (_, n) => ({id: 'session-' + String(n).padStart(6, '0'), employee_id: employeeId(n), state: 'WORKING', clock_in_utc: '2026-11-12T12:00:00Z'})),
      tt_attendance_exceptions: [], tt_correction_requests: [], tt_open_shifts: [], tt_hr_tickets: [],
      tt_payroll_periods: noPeriods ? [] : [{id: 'period-a', starts_on: '2026-11-01', ends_on: '2026-11-15', status: 'OPEN', export_sha256: null}],
      tt_employee_period_signoffs: Array.from({length: periodSignoffCount}, (_, n) => ({employee_id: employeeId(n), status: n > 0 && n === periodSignoffCount - 1 ? 'SUPERVISOR_APPROVED' : 'PENDING'})),
      tt_calculated_timecards: [{id: 'card-a', employee_id: employee.id, work_date_local: '2026-11-12', worked_minutes: 480, overtime_minutes: 30}],
    };
    const periodRead = q.scope === 'session' && ['tt_calculated_timecards', 'tt_employee_period_signoffs'].includes(q.table);
    if (periodRead && q.table === 'tt_calculated_timecards') data[q.table] = Array.from({length: periodCardCount}, (_, n) => ({
      id: 'card-' + String(n).padStart(6, '0'), employee_id: distinctCardEmployees ? employeeId(n) : lastCardEmployee && n === periodCardCount - 1 ? employeeId(periodSignoffCount - 1) : employee.id,
      worked_minutes: 480, overtime_minutes: 30,
    }));
    const cursor = q.filters?.find(f => f[0] === 'gt');
    const directoryRead = q.scope === 'session' && ['tt_employees', 'tt_work_sessions'].includes(q.table);
    if (directoryRead && cursor && q.table === directoryPageError) return {data: null, error: {message: 'fixture error'}, count: null};
    if (q.table === errorTable || periodRead && cursor && q.table === periodPageError) return {data: null, error: {message: 'fixture error'}, count: null};
    let selected = data[q.table];
    if (Array.isArray(selected)) {
      if (cursor) selected = selected.filter(row => row[cursor[1]] > cursor[2]);
      const order = q.filters?.find(f => f[0] === 'order');
      if (order && selected.every(row => typeof row[order[1]] === 'string')) selected = [...selected].sort((a, b) => a[order[1]].localeCompare(b[order[1]]));
    }
    const count = q.filters?.some(f => f[0] === 'select' && f[2]?.count === 'exact') && !(periodRead && missingPeriodCount || directoryRead && missingDirectoryCount) ? selected.length : null;
    if (Array.isArray(selected)) selected = selected.slice(0, Math.min(apiCap, q.filters?.find(f => f[0] === 'limit')?.[1] ?? Infinity));
    if (periodRead && cursor && emptyPeriodPage) selected = [];
    if (directoryRead && cursor && emptyDirectoryPage) selected = [];
    return {data: selected, error: null, count};
  }
  function client(scope) {
    return {
      from(table) {
        const q = {scope, table, filters: []};
        const builder = {then(resolve, reject) {return execute(q).then(resolve, reject);}};
        for (const method of ['select', 'eq', 'gt', 'neq', 'in', 'gte', 'lt', 'order', 'limit', 'maybeSingle']) {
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
    '../../../lib/time-tracking/paged-rows': loadTs('lib/time-tracking/paged-rows.ts'),
    './overtime-inbox': {OvertimeInbox: component('overtime')},
    './presence-review-inbox': {PresenceReviewInbox: component('presence')},
    '../sign-period': {SignPeriod: component('sign')},
    './board': Object.fromEntries(['CorrectionReview', 'ExceptionsBoard', 'PeriodForm', 'PeriodLock'].map(name => [name, component(name)])),
    '../asistencia.module.css': {},
  }).default;
  return {calls, events, rounds: () => round, render: async () => renderToStaticMarkup(await Page({searchParams: Promise.resolve({empresa: org})}))};
}
