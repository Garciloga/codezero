import { crmCommercialSignals, crmDate } from "./domain.ts";

export type CrmEvidence = {
  adoptionPercent?: number | null;
  adoptionObservedOn?: string | null;
  feedbackRating?: number | null;
  feedbackObservedOn?: string | null;
  completedMilestones?: number | null;
  totalMilestones?: number | null;
  lastInteractionAt?: string | null;
  overdueOpenTasks: number;
  renewalOn?: string | null;
  hasActiveRenewalOpportunity: boolean;
};

export type CrmHealthComponent = {
  name: "commercial" | "adoption" | "onboarding" | "customer_feedback";
  weight: number;
  score: number | null;
  note: string;
};
export type CrmHealth = {
  score: number | null;
  coveragePercent: number;
  risk: "unknown" | "low" | "medium" | "high";
  components: readonly CrmHealthComponent[];
};

/** Raw, human-entered evidence is historical fact, not verified product telemetry. */
export function crmFreshEvidence(
  value: number | null | undefined,
  observedOn: string | null | undefined,
  today: string,
  maxAgeDays = 90,
): number | null {
  if (!Number.isInteger(value) || value === null || value === undefined || value < 0 || value > 100 || !observedOn) return null;
  try {
    const observed = crmDate(observedOn,"observación",true)!;
    const now = crmDate(today,"hoy",true)!;
    const age = (Date.parse(now+"T00:00:00Z")-Date.parse(observed+"T00:00:00Z"))/86400000;
    return age >= 0 && age <= maxAgeDays ? value : null;
  } catch { return null; }
}

/**
 * Explainable CRM-only score. Missing/stale evidence is UNKNOWN, never zero or
 * an invented perfect score. At least 50% weight plus fresh direct customer
 * evidence is required; this is not a predictive churn model.
 */
export function crmHealthScore(input: CrmEvidence, today: string): CrmHealth {
  const commercial = crmCommercialSignals({
    lastInteractionAt:input.lastInteractionAt,
    overdueOpenTasks:input.overdueOpenTasks,
    renewalOn:input.renewalOn,
    hasActiveRenewalOpportunity:input.hasActiveRenewalOpportunity,
  },today).score;

  const adoption = crmFreshEvidence(input.adoptionPercent,input.adoptionObservedOn,today);
  const feedback = crmFreshEvidence(
    typeof input.feedbackRating === "number" && Number.isInteger(input.feedbackRating)
      && input.feedbackRating >= 0 && input.feedbackRating <= 10
      ? input.feedbackRating * 10 : null,
    input.feedbackObservedOn,today
  );
  const count = input.totalMilestones;
  const completed = input.completedMilestones;
  const onboarding = typeof count === "number" && Number.isInteger(count) && count > 0 &&
    typeof completed === "number" && Number.isInteger(completed) && completed >= 0 && completed <= count
    ? Math.round(completed*100/count) : null;

  const components: CrmHealthComponent[] = [
    {name:"commercial",weight:35,score:commercial,note:commercial===null?"No hay señales comerciales":"Interacciones, tareas y renovación"},
    {name:"adoption",weight:30,score:adoption,note:adoption===null?"Sin observación vigente de adopción":"Estimación manual de adopción"},
    {name:"onboarding",weight:20,score:onboarding,note:onboarding===null?"Sin hitos medibles":"Hitos CRM completados"},
    {name:"customer_feedback",weight:15,score:feedback,note:feedback===null?"Sin calificación vigente":"Calificación individual 0–10 (no NPS agregado)"},
  ];
  const observed = components.filter(c=>c.score!==null);
  const coveragePercent = observed.reduce((n,c)=>n+c.weight,0);
  const hasDirect = adoption !== null || feedback !== null;
  if (coveragePercent < 50 || !hasDirect) {
    return {score:null,coveragePercent,risk:"unknown",components};
  }
  const score = Math.round(
    observed.reduce((total,c)=>total+c.weight*c.score!,0)/coveragePercent
  );
  return {
    score,
    coveragePercent,
    risk:score<50?"high":score<75?"medium":"low",
    components,
  };
}
