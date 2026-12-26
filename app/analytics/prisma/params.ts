const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const COHORT = /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|unassigned)$/i;
/** Strict allow-list parsing: unknown, repeated or malformed parameters are rejected. */
export function analyticsParams(query: Record<string, string | string[] | undefined>, allowed: string[]) {
  for (const [k, v] of Object.entries(query)) if (!allowed.includes(k) || typeof v !== 'string' || v.length > 100) return null;
  const org = (query.empresa as string | undefined) || null;
  if (org !== null && !UUID.test(org)) return null;
  const a = (query.a as string | undefined) || null, b = (query.b as string | undefined) || null;
  if ((a && !COHORT.test(a)) || (b && !COHORT.test(b)) || (!!a !== !!b) || (a && a === b)) return null;
  const month = (query.mes as string | undefined) || null;
  if (month && !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return null;
  return {org, cohorts: a && b ? [a, b] as [string, string] : null, month};
}
