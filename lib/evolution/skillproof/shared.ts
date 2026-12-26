// Ported from PR #293 (feat/garciloga-evolution-master @ 173dc4fd, lib/future-modules/shared.ts). Logic unchanged.
/** Pure domain utilities. NEVER use these checks as a replacement for Auth/RLS. */
export type FoundationIssue =
  | 'INVALID_INPUT' | 'TENANT_MISMATCH' | 'SUBJECT_MISMATCH' | 'DUPLICATE_ID'
  | 'UNVERIFIED_EVIDENCE' | 'INSUFFICIENT_EVIDENCE' | 'INVALID_REVIEWER'
  | 'INVALID_TIME' | 'SUPPRESSED_SMALL_GROUP' | 'INVALID_LEVEL' | 'INVALID_COHORT';

export type DomainResult<T> =
  | { ok: true; value: T }
  | { ok: false; reason: FoundationIssue };

export const ok = <T>(value: T): DomainResult<T> => ({ ok: true, value });
export const blocked = <T = never>(reason: FoundationIssue): DomainResult<T> => ({ ok: false, reason });
export const validId = (value: unknown): value is string =>
  typeof value === 'string' && value.length > 0 && value.length <= 120 &&
  value.trim() === value && /^[A-Za-z0-9][A-Za-z0-9:_-]*$/.test(value);
export const validTimestamp = (value: unknown): value is string => {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?Z$/.test(value)) return false;
  const d = new Date(value);
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 19) === value.slice(0, 19);
};
export const validCompetencyLevel = (v: unknown): v is 0 | 1 | 2 | 3 | 4 =>
  Number.isInteger(v) && Number(v) >= 0 && Number(v) <= 4;
