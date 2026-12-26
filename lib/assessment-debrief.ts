import {
  ADVANCED_COMPETENCIES,
  ADVANCED_STAGES,
  advancedSummary,
  startAdvanced,
  type AdvancedCompetency,
  type AdvancedMetrics,
  type AdvancedState,
} from "./advanced-assessment.ts";

// Provisional, explainable debrief of a single synthetic scenario. Never
// interpret it as personality, employability, or an approved competency level.
export const ASSESSMENT_DEBRIEF_VERSION = "decision-debrief-v1.0" as const;
export type DebriefSkill = AdvancedCompetency;
export type DebriefBand = "strength_to_explore" | "practice_next" | "insufficient_evidence";
export type DebriefSkillFinding = {
  skill: DebriefSkill;
  band: DebriefBand;
  observations: number;
  evidenceStages: number[];
};
export type DebriefRouteKey = "customer_success" | "implementation" | "operations_analysis";
export type DebriefRoute = {
  key: DebriefRouteKey;
  relatedSkills: DebriefSkill[];
  evidenceStages: number[];
};
export type DebriefDecision = {
  stage: number;
  scene: string;
  choice: string;
  critical: boolean;
};
export type AssessmentDebrief = {
  modelVersion: typeof ASSESSMENT_DEBRIEF_VERSION;
  scope: "single_synthetic_simulation";
  completedStages: number;
  decisions: DebriefDecision[];
  strengths: DebriefSkillFinding[];
  developmentAreas: DebriefSkillFinding[];
  missingEvidence: DebriefSkillFinding[];
  supportSkills: DebriefSkill[];
  criticalStages: number[];
  exploratoryRoutes: DebriefRoute[];
  outcomeChange: AdvancedMetrics;
  requiresHumanReview: true;
};

export function buildAssessmentDebrief(state: AdvancedState): AssessmentDebrief {
  // Do not produce personal feedback based on an interrupted attempt.
  if (state.step !== ADVANCED_STAGES.length || state.events.length !== ADVANCED_STAGES.length) {
    throw Error("UNFINISHED");
  }
  advancedSummary(state); // preserve shared completion invariants
  const findings: DebriefSkillFinding[] = ADVANCED_COMPETENCIES.map(skill => {
    const observed = state.events.filter(event => event.tradeoffCategory === skill);
    const average = observed.length >= 2
      ? observed.reduce((total, event) => total + event.rating, 0) / observed.length
      : null;
    return {
      skill,
      observations: observed.length,
      evidenceStages: observed.map(event => event.stage),
      band: average === null ? "insufficient_evidence"
        : average >= 3 ? "strength_to_explore" : "practice_next",
    };
  });
  const strengths = findings.filter(item => item.band === "strength_to_explore");
  const developmentAreas = findings.filter(item => item.band === "practice_next");
  const missingEvidence = findings.filter(item => item.band === "insufficient_evidence");
  const hasStrength = (skill: DebriefSkill) => strengths.some(item => item.skill === skill);
  // These are hypotheses about related activities, never automated job matches.
  const routes: {key: DebriefRouteKey; skills: DebriefSkill[]}[] = [
    {key: "customer_success", skills: ["diagnosis", "planning"]},
    {key: "implementation", skills: ["planning"]},
    {key: "operations_analysis", skills: ["data"]},
  ];
  const exploratoryRoutes = routes
    .filter(route => route.skills.every(hasStrength))
    .map(({key, skills}) => ({
      key,
      relatedSkills: skills,
      evidenceStages: [...new Set(skills.flatMap(skill =>
        findings.find(item => item.skill === skill)?.evidenceStages ?? []))].sort((a, b) => a - b),
    }));
  const initial = startAdvanced().metrics;
  const outcomeChange: AdvancedMetrics = {
    trust: state.metrics.trust - initial.trust,
    adoption: state.metrics.adoption - initial.adoption,
    risk: state.metrics.risk - initial.risk,
    budget: state.metrics.budget - initial.budget,
    days: state.metrics.days - initial.days,
  };
  return {
    modelVersion: ASSESSMENT_DEBRIEF_VERSION,
    scope: "single_synthetic_simulation",
    completedStages: state.step,
    decisions: state.events.map(event => ({
      stage: event.stage, scene: event.scene, choice: event.choice, critical: event.critical,
    })),
    strengths, developmentAreas, missingEvidence,
    supportSkills: developmentAreas.map(item => item.skill),
    criticalStages: state.events.filter(event => event.critical).map(event => event.stage),
    exploratoryRoutes, outcomeChange, requiresHumanReview: true,
  };
}

