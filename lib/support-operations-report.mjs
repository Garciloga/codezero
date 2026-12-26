// Support-only, read-only reporting contract. Never queries other domains or sends alerts.
export const SUPPORT_STATUSES = Object.freeze(['open', 'in_progress', 'waiting_user', 'resolved', 'closed']);
export const SUPPORT_PRIORITIES = Object.freeze(['low', 'normal', 'high', 'urgent']);
const TERMINAL = new Set(['resolved', 'closed']);
const dateMs = (value) => {
  if (typeof value !== 'string' || !value) return null;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : null;
};
const hoursBetween = (start, end) => {
  const a = dateMs(start);
  const b = dateMs(end);
  return a === null || b === null || b < a ? null : (b - a) / 3600000;
};
const roundedAverage = (values) => values.length
  ? Math.round((values.reduce((sum, value) => sum + value, 0) / values.length) * 100) / 100
  : null;
const active = (ticket) => !TERMINAL.has(ticket.status);
const safeTicket = (ticket) => ticket && Number.isSafeInteger(ticket.id) && ticket.id > 0
  && SUPPORT_STATUSES.includes(ticket.status) && SUPPORT_PRIORITIES.includes(ticket.priority)
  && dateMs(ticket.created_at) !== null;

/** Deterministic, side-effect-free SLA candidates; downstream adapters must dedupe and authorize. */
export function buildSupportEscalations(tickets, at = new Date().toISOString()) {
  const now = dateMs(at);
  if (now === null) throw new TypeError('INVALID_REPORT_TIME');
  if (!Array.isArray(tickets)) throw new TypeError('INVALID_TICKETS');
  const result = [];
  for (const ticket of tickets) {
    if (!safeTicket(ticket) || !active(ticket)) continue;
    const pending = [];
    const responseDue = dateMs(ticket.first_response_due_at);
    const resolutionDue = dateMs(ticket.resolution_due_at);
    if (ticket.priority === 'urgent' && !ticket.assigned_to) {
      pending.push({kind: 'urgent_unassigned', due: dateMs(ticket.created_at)});
    }
    if (!ticket.first_response_at && responseDue !== null) {
      if (now > responseDue) pending.push({kind: 'response_overdue', due: responseDue});
      else if (now >= responseDue - 3600000) pending.push({kind: 'response_at_risk', due: responseDue});
    }
    if (!ticket.resolved_at && resolutionDue !== null) {
      if (now > resolutionDue) pending.push({kind: 'resolution_overdue', due: resolutionDue});
      else if (now >= resolutionDue - 4 * 3600000) pending.push({kind: 'resolution_at_risk', due: resolutionDue});
    }
    for (const {kind, due} of pending) {
      result.push({ticketId: ticket.id, kind, priority: ticket.priority,
        dueAt: new Date(due).toISOString(), assigned: Boolean(ticket.assigned_to),
        hoursPastDue: Math.round((now - due) / 36000) / 100,
        // Stable across read-only polls; never contains user PII.
        dedupeKey: `support-ticket:${ticket.id}:${kind}:${due}`});
    }
  }
  const rank = {response_overdue: 0, resolution_overdue: 1, urgent_unassigned: 2,
    response_at_risk: 3, resolution_at_risk: 4};
  return result.sort((a,b) => rank[a.kind] - rank[b.kind]
    || a.ticketId - b.ticketId || a.dedupeKey.localeCompare(b.dedupeKey));
}

/** Summary describes only the provided, bounded support-ticket sample. */
export function summarizeSupportTickets(tickets, at = new Date().toISOString()) {
  const now = dateMs(at);
  if (now === null) throw new TypeError('INVALID_REPORT_TIME');
  if (!Array.isArray(tickets)) throw new TypeError('INVALID_TICKETS');
  const counts = (values) => Object.fromEntries(values.map(v => [v, 0]));
  const out = {sampleSize: 0, excludedRows: 0, active: 0, unassignedActive: 0,
    byStatus: counts(SUPPORT_STATUSES), byPriority: counts(SUPPORT_PRIORITIES),
    byModule: {}, responseObserved: 0, responseLate: 0, responseOverdueOpen: 0,
    resolutionObserved: 0, resolutionLate: 0, resolutionOverdueOpen: 0,
    averageResponseHours: null, averageResolutionHours: null, escalationCandidates: 0};
  const responseDurations = [], resolutionDurations = [], valid = [];
  for (const row of tickets) {
    if (!safeTicket(row)) {out.excludedRows++; continue;}
    const t = row;
    valid.push(t);
    out.sampleSize++;
    out.byStatus[t.status]++;
    out.byPriority[t.priority]++;
    const moduleKey = typeof t.affected_module === 'string' && /^[a-z_]{1,80}$/.test(t.affected_module)
      ? t.affected_module : 'other';
    out.byModule[moduleKey] = (out.byModule[moduleKey] ?? 0) + 1;
    if (active(t)) {out.active++; if (!t.assigned_to) out.unassignedActive++;}
    const dueResponse = dateMs(t.first_response_due_at);
    const dueResolution = dateMs(t.resolution_due_at);
    const response = dateMs(t.first_response_at);
    const resolution = dateMs(t.resolved_at);
    const responseDuration = hoursBetween(t.created_at, t.first_response_at);
    const resolutionDuration = hoursBetween(t.created_at, t.resolved_at);
    if (responseDuration !== null) {responseDurations.push(responseDuration);out.responseObserved++;}
    if (resolutionDuration !== null) {resolutionDurations.push(resolutionDuration);out.resolutionObserved++;}
    if (response !== null && dueResponse !== null && response > dueResponse) out.responseLate++;
    if (resolution !== null && dueResolution !== null && resolution > dueResolution) out.resolutionLate++;
    if (active(t) && response === null && dueResponse !== null && now > dueResponse) out.responseOverdueOpen++;
    if (active(t) && resolution === null && dueResolution !== null && now > dueResolution) out.resolutionOverdueOpen++;
  }
  out.averageResponseHours = roundedAverage(responseDurations);
  out.averageResolutionHours = roundedAverage(resolutionDurations);
  out.escalationCandidates = buildSupportEscalations(valid, at).length;
  return out;
}
