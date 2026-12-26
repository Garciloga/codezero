// Pure helpers for the workforce rotation dashboard: period parsing, the previous comparable
// period and turning the SQL read model into the existing rotation engine's input.
import { summarizeWorkforceRotation } from './rotation-metrics.mjs';

const DAY = 86_400_000;
const iso = ms => new Date(ms).toISOString().slice(0, 10);
const parseDay = value => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return NaN;
  const ms = Date.parse(value + 'T00:00:00Z');
  return Number.isFinite(ms) && iso(ms) === value ? ms : NaN;
};

/** Period [from, to) from ?mes=YYYY-MM (calendar month) or ?desde&hasta (inclusive end). Default: current month. */
export function rotationPeriod({ mes, desde, hasta } = {}, today) {
  if (typeof desde === 'string' && typeof hasta === 'string') {
    const start = parseDay(desde), last = parseDay(hasta);
    if (!Number.isFinite(start) || !Number.isFinite(last) || last < start || (last - start) / DAY > 365) return null;
    return { from: iso(start), to: iso(last + DAY), label: `${desde} a ${hasta}` };
  }
  const month = typeof mes === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(mes) ? mes : String(today).slice(0, 7);
  const [y, m] = month.split('-').map(Number);
  const start = Date.UTC(y, m - 1, 1), end = Date.UTC(y, m, 1);
  if (!Number.isFinite(start)) return null;
  return { from: iso(start), to: iso(end), month };
}

/** The comparable period right before: previous month for months, same length otherwise. */
export function previousPeriod(period) {
  if (period.month) {
    const [y, m] = period.month.split('-').map(Number);
    const prev = new Date(Date.UTC(y, m - 2, 1));
    const month = `${prev.getUTCFullYear()}-${String(prev.getUTCMonth() + 1).padStart(2, '0')}`;
    return { from: iso(prev.getTime()), to: period.from, month };
  }
  const length = Date.parse(period.to) - Date.parse(period.from);
  return { from: iso(Date.parse(period.from) - length), to: period.from };
}

/** SQL read model → engine summary. Missing contracts make the dataset incomplete (never 0 %). */
export function summarizeRotationReadModel(organizationId, period, model) {
  if (!model || typeof model !== 'object') return { status: 'UNAVAILABLE', reason: 'NO_DATA' };
  const missing = Number(model.activeMembersWithoutContract ?? 0);
  const summary = summarizeWorkforceRotation({
    organizationId,
    startUtc: period.from + 'T00:00:00Z',
    endUtc: period.to + 'T00:00:00Z',
    openingHeadcount: Number(model.openingHeadcount),
    closingHeadcount: Number(model.closingHeadcount),
    complete: Number.isSafeInteger(missing) && missing === 0,
    events: Array.isArray(model.events) ? model.events.map(e => ({ ...e, organizationId })) : null,
  });
  if (summary.status === 'UNAVAILABLE' && missing > 0) return { ...summary, reason: 'MEMBERS_WITHOUT_CONTRACT', missing };
  return summary;
}

/** Per-department rotation; each row reconciles on its own or is shown as unavailable. */
export function departmentRows(model) {
  return (Array.isArray(model?.departments) ? model.departments : []).map(d => {
    const average = d.openingHeadcount / 2 + d.closingHeadcount / 2;
    const reconciled = d.openingHeadcount + d.hires + d.rehires - d.departures === d.closingHeadcount;
    return { ...d, averageHeadcount: average, rotationPercent: !reconciled || average === 0 ? null : 100 * d.departures / average };
  });
}

/** Difference in percentage points; null when either side is unavailable. */
export function rotationDelta(current, previous) {
  if (current?.status !== 'AVAILABLE' || previous?.status !== 'AVAILABLE') return null;
  if (current.rotationPercent == null || previous.rotationPercent == null) return null;
  return current.rotationPercent - previous.rotationPercent;
}
