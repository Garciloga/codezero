import {COMPETENCIES, type CompetencyKey, type JobProfile, type competencyProfile} from '../competency-matrix.ts';
import {careerLadder, CAREER_STEPS} from '../career-ladder.ts';
import type {CompetencyCatalogPort} from './competency-catalog-port.ts';

/**
 * Hypothetical routes between existing published positions (JobProfile), built on the
 * canonical matrix (competencyProfile) and the existing career ladder. It describes what a
 * target position expects versus the person's own reviewed evidence, and which published
 * activities could address each gap. It never ranks people, predicts hiring, grants titles
 * or awards competencies.
 */
export const POSITION_ROUTES_CONTRACT_VERSION = 1 as const;
type Summary = ReturnType<typeof competencyProfile>;
export type RouteCompetencyState = 'covered' | 'gap_with_evidence' | 'insufficient_evidence' | 'no_evidence';
export type PositionRouteCompetency = {
  key: CompetencyKey; currentLevel: number; targetExpected: number; currentPositionExpected: number;
  state: RouteCompetencyState; alreadyExpectedInCurrentPosition: boolean;
};
export type PositionRoute = {
  positionKey: string; profileVersion: number;
  competencies: PositionRouteCompetency[];
  counts: Record<RouteCompetencyState, number>;
  ladder: {stage: string | null; nextStage: string}; // educational milestone, never a title
  opportunities: {activityKey: string; addresses: CompetencyKey[]}[];
};
export type PositionRoutesProjection = {
  contractVersion: typeof POSITION_ROUTES_CONTRACT_VERSION;
  kind: 'position_route_what_if';
  currentPosition: {positionKey: string; profileVersion: number};
  routes: PositionRoute[];
  provenance: {matrixRevision: string; catalogRevision: string};
  guarantees: {hypothetical: true; ranksPeople: false; predictsHiring: false; grantsTitle: false; awardsCompetency: false};
};

const KEYS = Object.keys(COMPETENCIES) as CompetencyKey[];
const POSITION = /^[a-z0-9_]{1,80}$/;
const ACTIVITY = /^[A-Za-z0-9_-]{1,100}$/;
const MIN_EVIDENCE = 3; // same threshold careerLadder uses
const MAX_TARGETS = 4, MAX_CANDIDATES = 500, MAX_OPPORTUNITIES = 5;
function fail(code: string): never { throw new Error(code); }
function checkProfile(p: JobProfile): void {
  if (!p || !POSITION.test(p.position_key) || !Number.isSafeInteger(p.version) || p.version < 1 ||
    !p.expected || !p.weights || Object.keys(p.expected).length !== KEYS.length ||
    !KEYS.every(k => Number.isInteger(p.expected[k]) && p.expected[k] >= 1 && p.expected[k] <= 4 &&
      ['high', 'medium', 'low'].includes(p.weights[k]))) fail('INVALID_POSITION_PROFILE');
}
function checkSummary(s: Summary): Map<CompetencyKey, {level: number; count: number}> {
  if (!s || !Array.isArray(s.competencies) || s.competencies.length !== KEYS.length) fail('INVALID_COMPETENCY_SUMMARY');
  const map = new Map<CompetencyKey, {level: number; count: number}>();
  for (const c of s.competencies) {
    if (!c || !KEYS.includes(c.key) || map.has(c.key) || !Number.isInteger(c.level) || c.level < 0 || c.level > 4 ||
      !Number.isInteger(c.count) || c.count < 0) fail('INVALID_COMPETENCY_SUMMARY');
    map.set(c.key, {level: c.level, count: c.count});
  }
  return map;
}

export function projectPositionRoutes(input: {
  summary: Summary; currentProfile: JobProfile; targetProfiles: readonly JobProfile[];
  candidateActivityKeys: readonly string[]; catalog: CompetencyCatalogPort;
}): PositionRoutesProjection {
  const {summary, currentProfile, targetProfiles, candidateActivityKeys, catalog} = input;
  const levels = checkSummary(summary);
  checkProfile(currentProfile);
  if (!Array.isArray(targetProfiles) || targetProfiles.length === 0 || targetProfiles.length > MAX_TARGETS) fail('INVALID_POSITION_TARGETS');
  const seen = new Set([currentProfile.position_key]);
  for (const t of targetProfiles) { checkProfile(t); if (seen.has(t.position_key)) fail('INVALID_POSITION_TARGETS'); seen.add(t.position_key); }
  if (!Array.isArray(candidateActivityKeys) || candidateActivityKeys.length > MAX_CANDIDATES ||
    new Set(candidateActivityKeys).size !== candidateActivityKeys.length || !candidateActivityKeys.every(k => ACTIVITY.test(k))) fail('INVALID_ROUTE_CANDIDATES');
  if (!catalog || typeof catalog.resolve !== 'function') fail('CATALOG_UNAVAILABLE');
  // Resolve once; unpublished/withdrawn activities resolve to null and are simply absent.
  const resolved = candidateActivityKeys.map(k => catalog.resolve(k)).filter(r => r !== null);
  for (const r of resolved) if (r.isEvidence !== false || r.matrixRevision !== catalog.matrixRevision) fail('STALE_COMPETENCY_CATALOG');

  const routes = targetProfiles.map((target): PositionRoute => {
    const competencies = KEYS.map((key): PositionRouteCompetency => {
      const {level, count} = levels.get(key)!;
      const expected = target.expected[key];
      const state: RouteCompetencyState = count === 0 ? 'no_evidence' : count < MIN_EVIDENCE ? 'insufficient_evidence'
        : level >= expected ? 'covered' : 'gap_with_evidence';
      return {key, currentLevel: level, targetExpected: expected, currentPositionExpected: currentProfile.expected[key], state,
        alreadyExpectedInCurrentPosition: currentProfile.expected[key] >= expected};
    });
    const counts = {covered: 0, gap_with_evidence: 0, insufficient_evidence: 0, no_evidence: 0};
    for (const c of competencies) counts[c.state]++;
    const open = new Set(competencies.filter(c => c.state !== 'covered').map(c => c.key));
    const opportunities = resolved
      .map(r => ({activityKey: r.activityKey, addresses: r.competencyKeys.filter(k => open.has(k))}))
      .filter(o => o.addresses.length > 0)
      .sort((a, b) => b.addresses.length - a.addresses.length || (a.activityKey < b.activityKey ? -1 : 1))
      .slice(0, MAX_OPPORTUNITIES);
    const ladder = careerLadder(summary, target);
    return {positionKey: target.position_key, profileVersion: target.version, competencies, counts,
      ladder: {stage: ladder.current >= 0 ? CAREER_STEPS[ladder.current] : null, nextStage: CAREER_STEPS[ladder.next]}, opportunities};
  });
  catalog.assertCurrent(catalog.matrixRevision, catalog.catalogRevision);
  return {contractVersion: POSITION_ROUTES_CONTRACT_VERSION, kind: 'position_route_what_if',
    currentPosition: {positionKey: currentProfile.position_key, profileVersion: currentProfile.version}, routes,
    provenance: {matrixRevision: catalog.matrixRevision, catalogRevision: catalog.catalogRevision},
    guarantees: {hypothetical: true, ranksPeople: false, predictsHiring: false, grantsTitle: false, awardsCompetency: false}};
}
