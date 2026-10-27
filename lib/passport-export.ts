import {createHash,randomBytes} from 'node:crypto';
import {COMPETENCIES,COMPETENCY_DEFINITIONS_VERSION,isCompetencyKey,type CompetencyEvidence,type CompetencyKey,type JobProfile} from './competency-matrix.ts';
import {canonicalCompetencyView} from './detroid/competency-view.ts';
import {passportCases,passportClaim,passportTimeline} from './professional-passport.ts';

/** C3 · Private, revocable passport export (JSON). Off by default; the SQL is a local
 * DRAFT. The token is shown once and stored only as sha-256. The document is built at
 * serve time from the holder's CURRENT evidence in the export's context and scope. */
export const PASSPORT_EXPORT_VERSION = 'passport-export-v1' as const;
export const MAX_EXPORT_DAYS = 30;
export const passportExportEnabled = (env: Record<string, string|undefined> = process.env) => env.GARCILOGA_PASSPORT_EXPORT === '1';

const TOKEN = /^[A-Za-z0-9_-]{43}$/;
export function newExportToken() {
  const token = randomBytes(32).toString('base64url');
  return {token, hash: createHash('sha256').update(token).digest()};
}
export const exportTokenHash = (token: unknown) => typeof token === 'string' && TOKEN.test(token) ? createHash('sha256').update(token).digest() : null;

export type ExportPart = 'levels'|'cases'|'timeline';
export type ExportScope = {competencies: CompetencyKey[]; from: string|null; to: string|null; include: ExportPart[]};
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const validDay = (v: unknown): v is string => typeof v === 'string' && DAY.test(v) && new Date(v + 'T00:00:00Z').toISOString().slice(0, 10) === v;
export function decodeExportScope(value: unknown): ExportScope|null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const v = value as Record<string, unknown>;
  if (Object.keys(v).length !== 4 || !['competencies', 'from', 'to', 'include'].every(k => Object.hasOwn(v, k))) return null;
  if (!Array.isArray(v.competencies) || !v.competencies.length || v.competencies.length > 10 || !v.competencies.every(isCompetencyKey)
    || new Set(v.competencies).size !== v.competencies.length) return null;
  if (!(v.from === null || validDay(v.from)) || !(v.to === null || validDay(v.to)) || (v.from && v.to && v.from > v.to)) return null;
  const parts: ExportPart[] = ['levels', 'cases', 'timeline'];
  if (!Array.isArray(v.include) || !v.include.length || !v.include.every(p => parts.includes(p as ExportPart)) || new Set(v.include).size !== v.include.length) return null;
  return {competencies: [...v.competencies] as CompetencyKey[], from: v.from as string|null, to: v.to as string|null, include: [...v.include] as ExportPart[]};
}

/** Pure document builder. `evidence` must be the holder's evidence in the export context. */
export function buildPassportExport(input: {userId: string; organizationId: string|null; evidence: CompetencyEvidence[];
  profile: JobProfile|null; scope: ExportScope; expiresAt: string; now: Date}) {
  const end = input.scope.to ? new Date(Math.min(input.now.getTime(), Date.parse(input.scope.to + 'T23:59:59.999Z'))) : input.now;
  const start = input.scope.from ? Date.parse(input.scope.from + 'T00:00:00Z') : -Infinity;
  const inWindow = input.evidence.filter(e => Date.parse(e.observed_at) >= start);
  const view = canonicalCompetencyView(inWindow, {userId: input.userId, organizationId: input.organizationId}, input.profile, end);
  const wanted = new Set(input.scope.competencies);
  const touches = (keys: CompetencyKey[]) => keys.some(k => wanted.has(k));
  return {
    version: PASSPORT_EXPORT_VERSION, definitionsVersion: COMPETENCY_DEFINITIONS_VERSION, profileVersion: view.profileVersion,
    context: view.context.kind, readAt: view.readAt, window: {from: input.scope.from, to: input.scope.to}, expiresAt: input.expiresAt,
    notice: 'not_a_certificate_or_diploma' as const,
    stages: {practice: 'not_validated', provisional: 'pending_human_review', reviewed: 'human_reviewed'} as const,
    levels: input.scope.include.includes('levels') ? view.competencies.filter(c => wanted.has(c.key)).map(c => ({
      key: c.key, name: COMPETENCIES[c.key], claim: passportClaim(c), validatedLevel: c.validatedLevel, requiredLevel: c.requiredLevel,
      independentCases: c.independentCaseCount, lastReviewedAt: c.lastReviewedAt})) : undefined,
    cases: input.scope.include.includes('cases') ? passportCases(inWindow.filter(e => Date.parse(e.observed_at) <= end.getTime()))
      .filter(c => touches(c.competencies)).map(({activityKey, kind, observedAt, competencies}) => ({activityKey, kind, observedAt, competencies: competencies.filter(k => wanted.has(k))})) : undefined,
    // Internal ids, case keys and reviewer identities never leave the platform.
    timeline: input.scope.include.includes('timeline') ? passportTimeline(inWindow, end).filter(e => touches(e.competencies))
      .map(({activityKey, observedAt, kind, stage, superseded, competencies}) => ({activityKey, observedAt, kind, stage, superseded, competencies: competencies.filter(k => wanted.has(k))})) : undefined,
  };
}
