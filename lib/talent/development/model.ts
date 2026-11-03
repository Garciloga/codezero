import { isTalentFeatureEnabled, talentGloballyEnabled, globallyDisabled, type FlagEnv, type OrgFlagRow } from '../core/flags.ts';
import { competencyProfile, type CompetencyEvidence, type JobProfile } from '../../competency-matrix.ts';
import { passportStatus } from '../../professional-passport.ts';
import { suggestedUnits } from '../../role-training-content.ts';
import { ONBOARDING_MILESTONES, evaluateOnboarding, type OnboardingState } from '../../people-development.ts';
import { integrationEnabled } from '../integration/policy.ts';
import { workspaceSandboxEnabled } from '../../workspace-sandbox.ts';

export const DEVELOPMENT_POLICY = 'talent-development-v1';
export const PHASES = [30, 60, 90] as const;
export type Phase = typeof PHASES[number];
export type Bridge = {
  id: string; organization_id: string; placement_id: string; user_id: string;
  position_key: string; start_date: string; state: 'invited'|'active'|'withdrawn';
  skills_shared: boolean; mobility_shared: boolean; version: number; accepted_at: string|null;
};
export type Review = {
  id: string; bridge_id: string; phase: Phase; retained: boolean;
  adaptation: 'on_track'|'needs_support'|'adapted'; source: 'observed'|'self_reported';
  recorded_at: string; next_review_on: string; summary: string;
};
export type CareerEvent = {
  id: string; bridge_id: string; kind: string; position_key: string;
  effective_on: string; recorded_at: string; actor_id: string; version: number;
};

export function developmentEnvironmentEnabled(env: FlagEnv) {
  const disabled=globallyDisabled(env);
  return talentGloballyEnabled(env) && env.TALENT_POSTHIRE_ENABLED === '1' && (workspaceSandboxEnabled(env) || (env.VERCEL_ENV === 'production' && integrationEnabled(env)))
    && !disabled.has('talent.core') && !disabled.has('talent.outcomes');
}
export function developmentEnabled(env: FlagEnv, flags: readonly OrgFlagRow[]) {
  return developmentEnvironmentEnabled(env)
    && isTalentFeatureEnabled('talent.outcomes', env, flags);
}

export function dueOn(start: string, phase: Phase) {
  const date = new Date(start + 'T00:00:00Z');
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== start) throw Error('TALENT_INVALID_INPUT');
  date.setUTCDate(date.getUTCDate() + phase);
  return date.toISOString().slice(0, 10);
}

/** Dates schedule a review; only a persisted human review completes it. */
export function progression(bridge: Bridge, reviews: Review[], state: OnboardingState, today: string) {
  const canonical = evaluateOnboarding(state, bridge.position_key);
  return PHASES.map(phase => {
    const review = reviews.find(r => r.bridge_id === bridge.id && r.phase === phase);
    const due = dueOn(bridge.start_date, phase);
    return { phase, due, status: review ? 'reviewed' : today >= due ? 'due' : 'scheduled',
      review: review ?? null, milestones: canonical.items.filter(m => m.phase === phase) };
  });
}

/** No selection assessment input. Only canonical, tenant-scoped educational evidence. */
export function evolution(evidence: CompetencyEvidence[], profile: JobProfile, scope: {organizationId: string; userId: string}, now = new Date()) {
  const scoped = evidence.filter(e => e.organization_id === scope.organizationId && e.user_id === scope.userId);
  const summary = competencyProfile(scoped, profile, now);
  return {
    competencies: summary.competencies.map(c => ({ key: c.key, name: c.name, level: c.level,
      expected: c.expected, count: c.count, status: passportStatus(c.level, c.count) })),
    proposals: summary.gaps.map(c => ({ key: c.key, baseline: c.level, target: c.expected!,
      activities: suggestedUnits(c.key).map(a => ({ key: a.key, title: a.title, route: a.route })),
      evidenceRequired: 'Práctica y entrega revisada con el mapa de competencias existente.' })),
  };
}

/** Transparent professional criteria; no personal traits, opaque score, or automatic promotion. */
export function mobilityFit(view: ReturnType<typeof evolution>) {
  const relevant = view.competencies.filter(c => c.expected !== null && c.expected > 0);
  const demonstrated = relevant.filter(c => c.level >= c.expected! && c.count >= 3);
  return { matched: demonstrated.length, required: relevant.length,
    gaps: relevant.filter(c => !demonstrated.includes(c)).map(c => ({key: c.key, expected: c.expected, level: c.level})),
    decision: 'human_review_required' as const };
}

/** Separate denominators and missing data. Self reports never inflate observed retention. */
export function outcomes(bridges: Bridge[], reviews: Review[], today: string) {
  return PHASES.map(phase => {
    const eligible = bridges.filter(b => b.accepted_at && dueOn(b.start_date, phase) <= today);
    const ids = new Set(eligible.map(b => b.id));
    const observed = reviews.filter(r => ids.has(r.bridge_id) && r.phase === phase && r.source === 'observed');
    const observedIds = new Set(observed.map(r => r.bridge_id));
    const selfReported = reviews.filter(r => ids.has(r.bridge_id) && !observedIds.has(r.bridge_id) && r.phase === phase && r.source === 'self_reported');
    const retained = observed.filter(r => r.retained).length;
    return { phase, eligible: eligible.length, observed: observed.length, selfReported: selfReported.length,
      missing: eligible.length - observed.length - selfReported.length, retained,
      retentionRate: observed.length ? retained / observed.length : null,
      needsSupport: observed.filter(r => r.adaptation === 'needs_support').length };
  });
}

export function positionAt(events: CareerEvent[], bridgeId: string, asOf: string) {
  return events.filter(e => e.bridge_id === bridgeId && ['invited','position_changed','promoted'].includes(e.kind) && e.effective_on <= asOf)
    .sort((a,b) => b.effective_on.localeCompare(a.effective_on) || b.version - a.version)[0]?.position_key ?? null;
}

export const canonicalMilestones = ONBOARDING_MILESTONES;
