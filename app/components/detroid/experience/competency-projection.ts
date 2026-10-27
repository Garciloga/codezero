import type {canonicalCompetencyView} from '../../../../lib/detroid/competency-view';

/** Projection of an ALREADY authorized, canonical snapshot: never score here. */
export type CanonicalCompetencySnapshot = ReturnType<typeof canonicalCompetencyView>;
export type CompetencyRow = CanonicalCompetencySnapshot['competencies'][number];
export type CompetencyCoverage = CompetencyRow['coverageState'];
export type CompetencyView =
  | {kind: 'loading' | 'empty' | 'error' | 'denied' | 'unavailable'}
  | {kind: 'ready'; source: 'authorized_canonical_competency_view'; snapshot: CanonicalCompetencySnapshot};

export const COMPETENCY_PAGE_SIZE = 6;
export type CompetencyFilter = CompetencyCoverage | 'all';

const isRecord = (item: unknown): item is Record<string, unknown> =>
  item !== null && typeof item === 'object' && !Array.isArray(item);
const positiveInt = (value: unknown): value is number => Number.isSafeInteger(value) && (value as number) > 0;
const nonnegativeInt = (value: unknown): value is number => Number.isSafeInteger(value) && (value as number) >= 0;
const validLevel = (value: unknown): boolean => value === null || (positiveInt(value) && (value as number) <= 4);
const validTarget = (value: unknown): boolean => value === null || (nonnegativeInt(value) && (value as number) <= 4);
const validIso = (value: unknown): value is string => typeof value === 'string' &&
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value;

/** Defense in depth only; not a substitute for server-side identity/membership/RLS. */
export function validCanonicalCompetencySnapshot(value: unknown): value is CanonicalCompetencySnapshot {
  if (!isRecord(value) || value.contractVersion !== 1 || !isRecord(value.context) ||
    !validIso(value.readAt) || !Array.isArray(value.competencies) ||
    !(value.profileVersion === null || positiveInt(value.profileVersion))) return false;
  const context = value.context;
  if (!(context.kind === 'individual' && context.id === null) &&
      !(context.kind === 'organization' && typeof context.id === 'string' && context.id.trim().length > 0)) return false;
  const keys = new Set<string>();
  for (const item of value.competencies) {
    if (!isRecord(item) || typeof item.key !== 'string' || !item.key.trim() ||
      typeof item.name !== 'string' || !item.name.trim() || keys.has(item.key) ||
      !validLevel(item.validatedLevel) || !validLevel(item.provisionalLevel) ||
      !validTarget(item.requiredLevel) || !nonnegativeInt(item.evidenceCount) ||
      !nonnegativeInt(item.independentCaseCount) || item.independentCaseCount > item.evidenceCount ||
      !['sufficient','pending_review','insufficient'].includes(String(item.coverageState)) ||
      !Array.isArray(item.sourceRefs) || item.sourceRefs.length !== item.evidenceCount ||
      item.sourceRefs.some(ref => typeof ref !== 'string' || !ref.trim()) ||
      new Set(item.sourceRefs).size !== item.sourceRefs.length ||
      !(item.lastReviewedAt === null || validIso(item.lastReviewedAt)) ||
      (item.lastReviewedAt !== null && Date.parse(item.lastReviewedAt as string) > Date.parse(value.readAt))) return false;
    // 'Sufficient' is the engine's coverage state, not a UI inference of mastery.
    if ((item.coverageState === 'sufficient') !== (item.validatedLevel !== null)) return false;
    keys.add(item.key);
  }
  return true;
}

/** These are categorical counts only, NOT a percentage of mastery or training. */
export function coverageCounts(rows: readonly Pick<CompetencyRow,'coverageState'>[]) {
  return rows.reduce((result,row) => {
    if (row.coverageState === 'sufficient') result.sufficient++;
    if (row.coverageState === 'pending_review') result.pending_review++;
    if (row.coverageState === 'insufficient') result.insufficient++;
    return result;
  },{sufficient:0,pending_review:0,insufficient:0});
}

export function competencyPage<R extends Pick<CompetencyRow,'key' | 'name' | 'coverageState'>>(
  rows: readonly R[],
  query: string, filter: CompetencyFilter, requestedPage: number,
) {
  const q = query.trim().toLocaleLowerCase().slice(0,120);
  const filtered = rows.filter(row => (filter === 'all' || row.coverageState === filter) &&
    (!q || row.name.toLocaleLowerCase().includes(q) || row.key.toLocaleLowerCase().includes(q)));
  const pageCount = Math.max(1,Math.ceil(filtered.length / COMPETENCY_PAGE_SIZE));
  const page = Number.isFinite(requestedPage) ? Math.max(0,Math.min(pageCount-1,Math.trunc(requestedPage))) : 0;
  const start = page*COMPETENCY_PAGE_SIZE;
  return {rows:filtered.slice(start,start+COMPETENCY_PAGE_SIZE),total:filtered.length,page,pageCount,start};
}
