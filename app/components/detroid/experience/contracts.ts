import type {AttemptJourney} from '../../../../lib/detroid/client';

/** Rendering-only boundary: authorization belongs to the calling service. */
export type StageSnapshot = {
  source: 'authorized_campaign';
  title: string;
  completedSteps: number | null;
  totalSteps: number | null;
};
export type DeliverySnapshot =
  | {kind: 'unknown'}
  | {kind: 'not_submitted' | 'pending_review' | 'reviewed'; source: 'authorized_submission'};
export type PracticeSnapshot = {
  source: 'authorized_debrief'; title: string; objective: string; criterion: string;
};
export type GoalSnapshot = {
  id: string; title: string;
  status: 'unknown' | 'pending' | 'in_progress' | 'completed';
  source: 'authorized_plan';
};
export type ExperienceView =
  | {kind: 'loading' | 'empty' | 'error' | 'denied'}
  | {kind: 'ready'; journey: AttemptJourney; stage?: StageSnapshot | null;
     delivery?: DeliverySnapshot | null; nextPractice?: PracticeSnapshot | null;
     goals?: readonly GoalSnapshot[] | null};

export type JourneySummary = {
  recordedDecisions: number;
  availableChoices: number;
  currentTitle: string | null;
  finished: boolean;
  /** The browser does not know the complete chapter denominator. */
  completionPercentage: null;
};

/** Summarize the authorized, visited-only Journey projection. */
export function summarizeJourney(journey: Pick<AttemptJourney, 'nodes' | 'choices' | 'current' | 'finished'>): JourneySummary {
  const recorded = new Set(journey.nodes.flatMap(node => node.decision && Number.isSafeInteger(node.decision.sequence)
    ? [node.decision.sequence] : []));
  const active = [...journey.nodes].reverse().find(node => node.id === journey.current);
  return {
    recordedDecisions: recorded.size,
    availableChoices: journey.finished ? 0 : journey.choices.length,
    currentTitle: active?.title ?? null,
    finished: journey.finished,
    completionPercentage: null,
  };
}

/** Only a supplied and coherent authorized campaign denominator permits a %. */
export function verifiedStageProgress(stage?: StageSnapshot | null): {completed: number; total: number; percent: number} | null {
  if (!stage || stage.source !== 'authorized_campaign') return null;
  const {completedSteps: completed, totalSteps: total} = stage;
  if (completed === null || total === null || !Number.isSafeInteger(completed) || !Number.isSafeInteger(total) || total <= 0 || completed < 0 || completed > total) return null;
  return {completed, total, percent: Math.round(100 * completed / total)};
}
