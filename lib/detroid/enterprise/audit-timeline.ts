/** Validate chronology in server-loaded, immutable corporate journals.
 * This is a consistency preflight, not identity authorization or a substitute for RLS.
 * Equality is allowed because one clock instant may legitimately span several events.
 */
const UTC_INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/;

function stamp(value: unknown): number | null {
  if (typeof value !== 'string' || !UTC_INSTANT.test(value)) return null;
  const instant = Date.parse(value);
  if (!Number.isFinite(instant) || new Date(instant).toISOString().slice(0,19) !== value.slice(0,19)) return null;
  return instant;
}

function ordered(events: readonly {at: unknown}[], floor: number): number | null {
  let previous = floor;
  for (const item of events) {
    if (!item || typeof item !== 'object') return null;
    const current = stamp(item.at);
    if (current === null || current < previous) return null;
    previous = current;
  }
  return previous;
}

/** Cross-check the stored latest submission and review timestamps against the
 * event log. Reviewers must not be able to backdate the human decision while
 * preserving a superficially ordered audit trail.
 */
function matchingEvaluationTimes(audit: unknown[], submissions: unknown): boolean {
  if (!Array.isArray(submissions)) return false;
  const eventsByParticipant = new Map<string, Record<string, unknown>[]>();
  for (const event of audit) {
    if (!event || typeof event !== 'object' || Array.isArray(event)) return false;
    const row = event as Record<string, unknown>;
    if (typeof row.participantId !== 'string') return false;
    const events = eventsByParticipant.get(row.participantId) ?? [];
    events.push(row);
    eventsByParticipant.set(row.participantId, events);
  }
  if (eventsByParticipant.size !== submissions.length) return false;
  const seen = new Set<string>();
  for (const candidate of submissions) {
    if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) return false;
    const submission = candidate as Record<string, unknown>;
    if (typeof submission.participantId !== 'string' || seen.has(submission.participantId)) return false;
    seen.add(submission.participantId);
    const events = eventsByParticipant.get(submission.participantId);
    if (!events?.length) return false;
    const latestSubmission = [...events].reverse().find(event => event.action === 'submit');
    if (!latestSubmission || submission.submittedAt !== latestSubmission.at) return false;
    const last = events[events.length - 1];
    if (submission.status === 'submitted') {
      if (last.action !== 'submit' || submission.review !== null) return false;
    } else if (submission.status === 'reviewed' || submission.status === 'needs_changes') {
      if (last.action !== 'review' || !submission.review ||
          typeof submission.review !== 'object' || Array.isArray(submission.review) ||
          (submission.review as Record<string, unknown>).reviewedAt !== last.at) return false;
    } else return false;
  }
  return true;
}

export function inspectCorporateAuditTimeline(
  publishedAt: unknown,
  teamAudit: unknown,
  evaluationAudit?: unknown,
  evaluationSubmissions?: unknown,
): {teamValid: boolean; evaluationValid: boolean} {
  const published = stamp(publishedAt);
  if (published === null || !Array.isArray(teamAudit) || teamAudit.length < 1)
    return {teamValid:false,evaluationValid:false};
  const teamEnd = ordered(teamAudit, published);
  if (teamEnd === null) return {teamValid:false,evaluationValid:false};
  if (evaluationAudit === undefined || evaluationAudit === null)
    return {teamValid:true,evaluationValid:evaluationSubmissions == null};
  if (!Array.isArray(evaluationAudit) || evaluationAudit.length === 0)
    return {teamValid:true,evaluationValid:false};
  const chronologyValid = ordered(evaluationAudit,teamEnd) !== null;
  return {teamValid:true,evaluationValid:chronologyValid &&
    (evaluationSubmissions === undefined || matchingEvaluationTimes(evaluationAudit,evaluationSubmissions))};
}
