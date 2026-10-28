import {requireLaboratoryPermission} from './access.ts';
import {disclosureSafeRate, type SafeMetric} from './analytics.ts';
import type {LaboratoryAccessSource} from './contracts.ts';
import type {CorporateTrainingCatalog, EvaluationJournal} from './evaluation.ts';

/**
 * Formative team suggestions built ONLY from development actions that a human reviewer
 * already wrote in a corporate evaluation review. This module never generates activities,
 * never assigns or enrolls anyone, never awards competencies and is not an employment evaluation.
 *
 * Contract consumed by maestro 4 (presentation) — versioned, do not change shape without v2.
 */
export const TEAM_RECOMMENDATIONS_CONTRACT = 'detroid.enterprise.team-recommendations/v1' as const;

/** Closed, immutable monthly facts for ONE team, produced by a trusted RLS-scoped adapter. */
export type SealedTeamReviewFacts = {
  organizationId: string;
  teamId: string;
  cohortMonth: string; // YYYY-MM
  sealedAt: string; // adapter guarantees no later updates
  activeTeamMemberIds: string[];
  evaluations: EvaluationJournal[];
};
export interface SealedTeamReviewSource {
  /** Server-originated, tenant-filtered rows. MUST NOT accept client-supplied rows or filters. */
  getSealedTeamReviews(organizationId: string, teamId: string, cohortMonth: string): Promise<SealedTeamReviewFacts | null>;
}

export type TeamRecommendationItem = {
  activityKey: string; // existing, active catalog activity only
  share: SafeMetric & {status: 'released'}; // coarse share of human-reviewed participants
};
export type TeamRecommendationReport = {
  contract: typeof TEAM_RECOMMENDATIONS_CONTRACT;
  organizationId: string;
  teamId: string;
  cohortMonth: string;
  basis: 'sealed_human_reviews';
  status: 'released' | 'suppressed';
  privacy: {threshold: 5; percentageGranularity: 10; personBreakdowns: 'disabled'};
  items: TeamRecommendationItem[];
  guarantees: {
    requiresHumanDecision: true; assignsActivity: false; enrollsUsers: false;
    awardsCompetency: false; isEmploymentEvaluation: false; simulationOnly: true;
  };
};

const ID = /^[A-Za-z0-9_-]{1,100}$/;
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/;
const MAX_ITEMS = 5;
const GUARANTEES: TeamRecommendationReport['guarantees'] = {
  requiresHumanDecision: true, assignsActivity: false, enrollsUsers: false,
  awardsCompetency: false, isEmploymentEvaluation: false, simulationOnly: true,
};
function fail(): never { throw new Error('TEAM_RECOMMENDATIONS_SOURCE_INVALID'); }
const goodId = (v: unknown): v is string =>
  typeof v === 'string' && ID.test(v) && !['__proto__', 'constructor', 'prototype'].includes(v);
function time(v: unknown): number {
  if (typeof v !== 'string' || !TIME.test(v)) fail();
  const n = Date.parse(v);
  if (!Number.isFinite(n) || new Date(n).toISOString().slice(0, 19) !== v.slice(0, 19)) fail();
  return n;
}
const monthEnd = (m: string) => { const [y, mm] = m.split('-').map(Number); return Date.UTC(y, mm, 1); };

/**
 * Pure projection. Counts distinct participants per activity; releases only coarse,
 * k-safe shares (both suggested and complementary populations >= 5). No person IDs,
 * assignment IDs, notes, rationales or exact counts ever leave this function.
 */
export function teamRecommendationProjection(
  facts: SealedTeamReviewFacts, activeActivityKeys: ReadonlySet<string>,
  organizationId: string, teamId: string, month: string, now: string,
): TeamRecommendationReport {
  if (!goodId(organizationId) || !goodId(teamId) || !MONTH.test(month)) throw new Error('INVALID_TEAM_RECOMMENDATIONS_REQUEST');
  const at = time(now);
  if (at <= monthEnd(month)) throw new Error('TEAM_RECOMMENDATIONS_PERIOD_NOT_SEALED');
  if (!facts || facts.organizationId !== organizationId || facts.teamId !== teamId || facts.cohortMonth !== month ||
    !Array.isArray(facts.activeTeamMemberIds) || !Array.isArray(facts.evaluations) ||
    time(facts.sealedAt) < monthEnd(month) || time(facts.sealedAt) > at) fail();

  const members = new Set<string>();
  for (const m of facts.activeTeamMemberIds) { if (!goodId(m) || members.has(m)) fail(); members.add(m); }

  const reviewedPeople = new Set<string>();
  const suggestedBy = new Map<string, Set<string>>();
  const assignments = new Set<string>();
  for (const ev of facts.evaluations) {
    // Cross-tenant or cross-team rows abort the whole report instead of being filtered.
    if (!ev || ev.organizationId !== organizationId || ev.teamId !== teamId ||
      !goodId(ev.assignmentId) || assignments.has(ev.assignmentId) || !Array.isArray(ev.submissions)) fail();
    assignments.add(ev.assignmentId);
    const seen = new Set<string>();
    for (const s of ev.submissions) {
      if (!s || !goodId(s.participantId) || seen.has(s.participantId) ||
        !['submitted', 'needs_changes', 'reviewed'].includes(s.status)) fail();
      seen.add(s.participantId);
      if (s.status === 'submitted') { if (s.review !== null) fail(); continue; }
      const r = s.review;
      if (!r || r.outcome !== s.status || !goodId(r.reviewerId) || r.reviewerId === s.participantId ||
        !Array.isArray(r.developmentActions) || r.developmentActions.length > 8) fail();
      // Departed members are excluded rather than exposed; never counted as current team.
      if (!members.has(s.participantId)) continue;
      reviewedPeople.add(s.participantId);
      for (const a of r.developmentActions) {
        if (!a || !goodId(a.activityKey)) fail();
        if (!activeActivityKeys.has(a.activityKey)) continue; // withdrawn activity: never a stale suggestion
        const who = suggestedBy.get(a.activityKey) ?? new Set<string>();
        who.add(s.participantId); suggestedBy.set(a.activityKey, who);
      }
    }
  }

  const items: TeamRecommendationItem[] = [];
  for (const [activityKey, who] of suggestedBy) {
    const share = disclosureSafeRate(who.size, reviewedPeople.size);
    if (share.status === 'released') items.push({activityKey, share: share as TeamRecommendationItem['share']});
  }
  items.sort((a, b) => (b.share.percent! - a.share.percent!) || (a.activityKey < b.activityKey ? -1 : 1));
  const released = items.slice(0, MAX_ITEMS);
  return {
    contract: TEAM_RECOMMENDATIONS_CONTRACT, organizationId, teamId, cohortMonth: month,
    basis: 'sealed_human_reviews', status: released.length ? 'released' : 'suppressed',
    privacy: {threshold: 5, percentageGranularity: 10, personBreakdowns: 'disabled'},
    items: released, guarantees: GUARANTEES,
  };
}

export function teamRecommendationService(deps: {
  access: LaboratoryAccessSource; source: SealedTeamReviewSource;
  catalog: CorporateTrainingCatalog; clock?: () => string;
}) {
  return {
    async report(authenticatedActorId: string, organizationId: string, teamId: string, month: string): Promise<TeamRecommendationReport> {
      if (!goodId(organizationId) || !goodId(teamId) || !MONTH.test(month)) throw new Error('INVALID_TEAM_RECOMMENDATIONS_REQUEST');
      // Team-scoped 'review' (not generic 'read'): these derive from human evaluation content.
      await requireLaboratoryPermission(deps.access, authenticatedActorId, {organizationId, teamId}, 'review');
      const facts = await deps.source.getSealedTeamReviews(organizationId, teamId, month);
      if (!facts) throw new Error('TEAM_RECOMMENDATIONS_UNAVAILABLE');
      const keys = new Set<string>();
      for (const ev of Array.isArray(facts.evaluations) ? facts.evaluations : [])
        for (const s of Array.isArray(ev?.submissions) ? ev.submissions : [])
          for (const a of Array.isArray(s?.review?.developmentActions) ? s.review!.developmentActions : [])
            if (goodId(a?.activityKey)) keys.add(a.activityKey);
      const active = new Set<string>();
      for (const key of keys) {
        let found: {key: string; active: boolean} | null;
        try { found = await deps.catalog.findActivity(key); } catch { throw new Error('TEAM_RECOMMENDATIONS_UNAVAILABLE'); }
        if (found && found.key === key && found.active === true) active.add(key);
      }
      const report = teamRecommendationProjection(facts, active, organizationId, teamId, month,
        (deps.clock ?? (() => new Date().toISOString()))());
      // Revocation between read and response blocks the result. SQL/RLS must also protect reads.
      await requireLaboratoryPermission(deps.access, authenticatedActorId, {organizationId, teamId}, 'review');
      return report;
    },
  };
}

// ---------------------------------------------------------------------------
// v2: enrich v1 items with canonical competencies through the competencias port.
// v1 is unchanged; v2 is an additive, separately versioned contract.
// ---------------------------------------------------------------------------
import type {CompetencyCatalogPort} from '../competency-catalog-port.ts';
import type {CompetencyKey} from '../../competency-matrix.ts';

export const TEAM_RECOMMENDATIONS_CONTRACT_V2 = 'detroid.enterprise.team-recommendations/v2' as const;
export type TeamRecommendationItemV2 = TeamRecommendationItem & {
  /** Canonical keys for formative context only. NEVER evidence or a competency award. */
  competencyKeys: CompetencyKey[];
};
export type TeamRecommendationReportV2 = Omit<TeamRecommendationReport, 'contract' | 'items'> & {
  contract: typeof TEAM_RECOMMENDATIONS_CONTRACT_V2;
  items: TeamRecommendationItemV2[];
  provenance: {competencyContract: string; matrixRevision: string; catalogRevision: string};
};

/** Pure. Items the port cannot resolve are dropped (withdrawn since the review); never invented. */
export function enrichTeamRecommendations(report: TeamRecommendationReport, port: CompetencyCatalogPort): TeamRecommendationReportV2 {
  if (!report || report.contract !== TEAM_RECOMMENDATIONS_CONTRACT || !port ||
    port.organizationId !== report.organizationId) throw new Error('TEAM_RECOMMENDATIONS_PORT_MISMATCH');
  const items: TeamRecommendationItemV2[] = [];
  for (const item of report.items) {
    const resolved = port.resolve(item.activityKey);
    if (!resolved) continue;
    if (resolved.isEvidence !== false || resolved.matrixRevision !== port.matrixRevision ||
      resolved.catalogRevision !== port.catalogRevision) throw new Error('TEAM_RECOMMENDATIONS_PORT_MISMATCH');
    items.push({activityKey: item.activityKey, share: {...item.share}, competencyKeys: [...resolved.competencyKeys]});
  }
  return {...report, contract: TEAM_RECOMMENDATIONS_CONTRACT_V2, status: items.length ? 'released' : 'suppressed', items,
    provenance: {competencyContract: port.contract, matrixRevision: port.matrixRevision, catalogRevision: port.catalogRevision}};
}

/** v2 service: same authorization as v1, plus drift check of matrix/catalog before responding. */
export function teamRecommendationServiceV2(deps: Parameters<typeof teamRecommendationService>[0] & {
  competencyPort: (organizationId: string) => Promise<CompetencyCatalogPort>;
}) {
  const v1 = teamRecommendationService(deps);
  return {
    async report(actorId: string, organizationId: string, teamId: string, month: string): Promise<TeamRecommendationReportV2> {
      const base = await v1.report(actorId, organizationId, teamId, month); // authorizes before and after its read
      let port: CompetencyCatalogPort;
      try { port = await deps.competencyPort(organizationId); } catch { throw new Error('TEAM_RECOMMENDATIONS_UNAVAILABLE'); }
      const out = enrichTeamRecommendations(base, port);
      port.assertCurrent(out.provenance.matrixRevision, out.provenance.catalogRevision);
      // Final re-check: the port read happened after v1's last authorization.
      await requireLaboratoryPermission(deps.access, actorId, {organizationId, teamId}, 'review');
      return out;
    },
  };
}
