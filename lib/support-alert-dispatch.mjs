/**
 * Support-owned alert contract, deliberately free of transport side effects.
 * It describes potential events for an independently authorized notification
 * provider. It never resolves recipients, sends mail or changes ticket state.
 */
const VALID_KINDS = new Set([
  'urgent_unassigned', 'response_overdue', 'resolution_overdue',
  'response_at_risk', 'resolution_at_risk',
]);
const VALID_PRIORITIES = new Set(['low', 'normal', 'high', 'urgent']);
const MAX_BATCH = 100;
const epoch = (s) => {
  if (typeof s !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(s)) return null;
  const n = Date.parse(s);
  return Number.isFinite(n) && new Date(n).toISOString() === s ? n : null;
};

function checkedCandidate(candidate) {
  if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate) ||
      !Number.isSafeInteger(candidate.ticketId) || candidate.ticketId <= 0 ||
      !VALID_KINDS.has(candidate.kind) || !VALID_PRIORITIES.has(candidate.priority) ||
      typeof candidate.assigned !== 'boolean') throw new TypeError('INVALID_ALERT_CANDIDATE');
  const due = epoch(candidate.dueAt);
  if (due === null || due < 0 ||
      candidate.dedupeKey !== `support-ticket:${candidate.ticketId}:${candidate.kind}:${due}`) {
    throw new TypeError('INVALID_ALERT_IDENTITY');
  }
  // Candidates carry no tenant, actor, address, message body or credential.
  return Object.freeze({
    eventType: `support.sla.${candidate.kind}`,
    subjectType: 'support_ticket', subjectId: candidate.ticketId,
    dueAt: candidate.dueAt, priority: candidate.priority,
    recipientScope: 'platform_support_staff',
    dedupeKey: candidate.dedupeKey,
  });
}

/**
 * The existing workstream supplies candidates via buildSupportEscalations().
 * `persistedKeys` MUST come from a durable adapter to avoid duplicates across
 * executions. This planner alone is not a durable delivery guarantee.
 */
export function planSupportAlerts(candidates, {persistedKeys = [], limit = MAX_BATCH} = {}) {
  if (!Array.isArray(candidates) || !Array.isArray(persistedKeys) ||
      !Number.isSafeInteger(limit) || limit < 1 || limit > MAX_BATCH) {
    throw new TypeError('INVALID_ALERT_BATCH');
  }
  const known = new Set();
  for (const key of persistedKeys) {
    if (typeof key !== 'string' || key.length > 180) throw new TypeError('INVALID_KNOWN_KEY');
    known.add(key);
  }
  // Validate all inputs before returning anything; avoid partial batches.
  const validated = candidates.map(checkedCandidate);
  const result = [];
  for (const event of validated) {
    if (known.has(event.dedupeKey)) continue;
    known.add(event.dedupeKey);
    result.push(event);
    if (result.length === limit) break;
  }
  return Object.freeze(result);
}

/** A deterministic retry recommendation; actual queue claims remain in domain adapter. */
export function supportAlertRetry(attempt, nowIso) {
  if (!Number.isSafeInteger(attempt) || attempt < 1 || attempt > 5) {
    throw new TypeError('INVALID_RETRY_ATTEMPT');
  }
  const now = epoch(nowIso);
  if (now === null) throw new TypeError('INVALID_RETRY_TIME');
  return Object.freeze({
    attempt,
    retryAt: attempt === 5 ? null : new Date(now + 60_000 * 2 ** (attempt - 1)).toISOString(),
    terminal: attempt === 5,
  });
}
