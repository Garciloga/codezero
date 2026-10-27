import type {ExperienceView} from './contracts.ts';
import type {CompetencyView} from './competency-projection.ts';
import {validCanonicalCompetencySnapshot} from './competency-projection.ts';
import type {ComparisonView} from './comparison-projection.ts';
import {validComparison} from './comparison-projection.ts';
import type {EnterpriseAnalyticsView} from './enterprise-projection.ts';
import {validEnterpriseSnapshot} from './enterprise-projection.ts';

export type ExpectedAttempt = {id: string; revision: number};
export type ExpectedComparisonPair = {left: ExpectedAttempt; right: ExpectedAttempt};

/** Supplied by an authenticated SERVER composition layer, never browser JSON.
 * The lease is a presentation gate, not a substitute for authorization/RLS. */
export type RenderLease =
  | {kind: 'loading' | 'denied'}
  | {kind: 'ready'; scope: {kind:'individual'; attempt: ExpectedAttempt | null; comparisonPair: ExpectedComparisonPair | null} | {kind:'organization'; organizationId:string}};
export type ExperienceCandidates = {
  experience: ExperienceView;
  competencies: CompetencyView;
  comparison: ComparisonView;
  enterprise: EnterpriseAnalyticsView;
};

/** Prevent stale or cross-context readbacks from reaching sibling components.
 * No data is carried forward when the access lease is revoked or unresolved. */
export function gateExperienceViews(lease: RenderLease, views: ExperienceCandidates): ExperienceCandidates {
  if (lease.kind !== 'ready') {
    const kind = lease.kind;
    return {experience:{kind},competencies:{kind},comparison:{kind},enterprise:{kind}};
  }
  if (lease.scope.kind === 'individual') {
    const attempt = lease.scope.attempt;
    const experience = views.experience.kind === 'ready' && (!attempt ||
      views.experience.journey.id !== attempt.id ||
      views.experience.journey.revision !== attempt.revision)
      ? {kind:'denied' as const} : views.experience;
    const competencies = views.competencies.kind === 'ready' &&
      (views.competencies.source !== 'authorized_canonical_competency_view' ||
       !validCanonicalCompetencySnapshot(views.competencies.snapshot) ||
       views.competencies.snapshot.context.kind !== 'individual')
      ? {kind:'denied' as const} : views.competencies;
    const comparison = views.comparison.kind === 'ready' &&
      (views.comparison.source !== 'authorized_personal_comparison' ||
       !validComparison(views.comparison.comparison) ||
       !lease.scope.comparisonPair ||
       views.comparison.comparison.left.id !== lease.scope.comparisonPair.left.id ||
       views.comparison.comparison.left.revision !== lease.scope.comparisonPair.left.revision ||
       views.comparison.comparison.right.id !== lease.scope.comparisonPair.right.id ||
       views.comparison.comparison.right.revision !== lease.scope.comparisonPair.right.revision)
      ? {kind:'denied' as const} : views.comparison;
    return {experience,competencies,comparison,enterprise:{kind:'denied'}};
  }
  // This workstream intentionally has no corporate attempt journey or
  // corporate saved-pair UI contract; the corporate service is distinct.
  const competencies = views.competencies.kind === 'ready' &&
    (views.competencies.source !== 'authorized_canonical_competency_view' ||
     !validCanonicalCompetencySnapshot(views.competencies.snapshot) ||
     views.competencies.snapshot.context.kind !== 'organization' ||
     views.competencies.snapshot.context.id !== lease.scope.organizationId)
    ? {kind:'denied' as const} : views.competencies;
  const enterprise = views.enterprise.kind === 'ready' &&
    (views.enterprise.source !== 'authorized_enterprise_aggregate_v1' ||
     !validEnterpriseSnapshot(views.enterprise.snapshot) ||
     views.enterprise.snapshot.organizationId !== lease.scope.organizationId)
    ? {kind:'denied' as const} : views.enterprise;
  return {experience:{kind:'denied'},competencies,comparison:{kind:'denied'},enterprise};
}
