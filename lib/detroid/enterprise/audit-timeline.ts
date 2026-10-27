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

export function inspectCorporateAuditTimeline(
  publishedAt: unknown,
  teamAudit: unknown,
  evaluationAudit?: unknown,
): {teamValid: boolean; evaluationValid: boolean} {
  const published = stamp(publishedAt);
  if (published === null || !Array.isArray(teamAudit) || teamAudit.length < 1)
    return {teamValid:false,evaluationValid:false};
  const teamEnd = ordered(teamAudit, published);
  if (teamEnd === null) return {teamValid:false,evaluationValid:false};
  if (evaluationAudit === undefined || evaluationAudit === null)
    return {teamValid:true,evaluationValid:true};
  if (!Array.isArray(evaluationAudit)) return {teamValid:true,evaluationValid:false};
  return {teamValid:true,evaluationValid:ordered(evaluationAudit,teamEnd)!==null};
}
