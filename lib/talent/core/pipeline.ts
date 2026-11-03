import type { ApplicationStage } from "./types.ts";

export const TERMINAL_STAGES: readonly ApplicationStage[] = ["hired", "rejected", "withdrawn"];

const FORWARD: Record<ApplicationStage, readonly ApplicationStage[]> = {
  sourced: ["screening"],
  screening: ["interview", "assessment"],
  interview: ["assessment", "shortlisted"],
  assessment: ["interview", "shortlisted"],
  shortlisted: ["interview", "offer"],
  offer: ["hired", "shortlisted"],
  hired: [], rejected: [], withdrawn: [],
};

/** Must stay identical to talent_private.stage_transition_allowed (checked by tests). */
export function canTransition(from: ApplicationStage, to: ApplicationStage): boolean {
  if (from === to || TERMINAL_STAGES.includes(from)) return false;
  if (to === "rejected" || to === "withdrawn") return true;
  return FORWARD[from].includes(to);
}

export function nextStages(from: ApplicationStage): ApplicationStage[] {
  return (Object.keys(FORWARD) as ApplicationStage[]).filter((to) => canTransition(from, to));
}
