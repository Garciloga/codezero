/**
 * Editorial ending-eligibility contract for candidate chapters 02–24.
 *
 * Audit 2026-10-27: in every candidate chapter the ending was chosen only at the last
 * decision node, so a path that skipped investigation could still pick the
 * "reviewed/traceable" ending — a result the case history cannot support. The engine
 * has no conditional transitions, so this contract is evaluated over a replayed State:
 * the strong ending is offered only when the case's accumulated narrative evidence
 * reaches `minEvidence` on arrival at `decisionNode`. The fallback ending is always open.
 *
 * Thresholds are the median arrival evidence across all structural paths (frozen
 * values; tests recompute the properties they must keep). Evidence is a fictional story
 * balance (see metric-semantics.ts), never a grade of the learner.
 * `shortcutStartChoice` names the opening shortcut used to check separation; chapter 07
 * has none because its three openings are all legitimate priorities.
 */
import type {Scenario, State} from '../engine.ts';

export type DetroidEndingGate = Readonly<{
  decisionNode: string;
  strongEnding: string;
  fallbackEnding: string;
  minEvidence: number;
  shortcutStartChoice: string | null;
}>;

export const DETROID_ENDING_GATES: Readonly<Record<string, DetroidEndingGate>> = Object.freeze({
  'detroid-ch02-discovery': {decisionNode: 'verification', strongEnding: 'reviewed-close', fallbackEnding: 'conditional-close', minEvidence: 38, shortcutStartChoice: 'announce'},
  'detroid-ch03-evidence': {decisionNode: 'audit', strongEnding: 'traceable-end', fallbackEnding: 'provisional-end', minEvidence: 56, shortcutStartChoice: 'patch'},
  'detroid-ch04-root-causes': {decisionNode: 'audit', strongEnding: 'verified-end', fallbackEnding: 'open-end', minEvidence: 48, shortcutStartChoice: 'surge'},
  'detroid-ch05-rival-hypotheses': {decisionNode: 'review', strongEnding: 'evidence-end', fallbackEnding: 'tradeoff-end', minEvidence: 75, shortcutStartChoice: 'blame'},
  'detroid-ch06-diagnostic-test': {decisionNode: 'readout', strongEnding: 'reviewed-end', fallbackEnding: 'conditional-end', minEvidence: 77, shortcutStartChoice: 'incentive'},
  'detroid-ch07-impact-urgency': {decisionNode: 'followup', strongEnding: 'reviewed-end', fallbackEnding: 'limited-end', minEvidence: 60, shortcutStartChoice: null},
  'detroid-ch08-capacity-commitments': {decisionNode: 'audit', strongEnding: 'audited-end', fallbackEnding: 'conditional-end', minEvidence: 71, shortcutStartChoice: 'all-dates'},
  'detroid-ch09-defensible-plan': {decisionNode: 'review', strongEnding: 'defensible-end', fallbackEnding: 'tentative-end', minEvidence: 95, shortcutStartChoice: 'quick-budget'},
  'detroid-ch10-solution-readiness': {decisionNode: 'handoff', strongEnding: 'reviewed-end', fallbackEnding: 'restricted-end', minEvidence: 106, shortcutStartChoice: 'rush'},
  'detroid-ch11-quality-delivery': {decisionNode: 'handoff', strongEnding: 'quality-end', fallbackEnding: 'limited-end', minEvidence: 109, shortcutStartChoice: 'announce'},
  'detroid-ch12-verify-results': {decisionNode: 'review', strongEnding: 'method-end', fallbackEnding: 'future-end', minEvidence: 105, shortcutStartChoice: 'claim'},
  'detroid-ch13-dependencies': {decisionNode: 'review', strongEnding: 'traceable-end', fallbackEnding: 'limited-end', minEvidence: 115, shortcutStartChoice: 'promise'},
  'detroid-ch14-scope-negotiation': {decisionNode: 'audit', strongEnding: 'signed-review-end', fallbackEnding: 'conditional-end', minEvidence: 103, shortcutStartChoice: 'yes'},
  'detroid-ch15-communicate-agreements': {decisionNode: 'audit', strongEnding: 'verified-comms-end', fallbackEnding: 'conditional-end', minEvidence: 130, shortcutStartChoice: 'broadcast'},
  'detroid-ch16-impact-identification': {decisionNode: 'audit', strongEnding: 'accountable-end', fallbackEnding: 'ongoing-end', minEvidence: 118, shortcutStartChoice: 'headline'},
  'detroid-ch17-recovery': {decisionNode: 'audit', strongEnding: 'recovery-end', fallbackEnding: 'limited-end', minEvidence: 87, shortcutStartChoice: 'promise'},
  'detroid-ch18-change-process': {decisionNode: 'audit', strongEnding: 'controlled-end', fallbackEnding: 'pending-end', minEvidence: 126, shortcutStartChoice: 'memo'},
  'detroid-ch19-interests-evidence': {decisionNode: 'review', strongEnding: 'exploration-end', fallbackEnding: 'provisional-end', minEvidence: 114, shortcutStartChoice: 'self-rating'},
  'detroid-ch20-bridge-case': {decisionNode: 'audit', strongEnding: 'bridge-end', fallbackEnding: 'provisional-end', minEvidence: 137, shortcutStartChoice: 'sell'},
  'detroid-ch21-review-exploration': {decisionNode: 'audit', strongEnding: 'review-end', fallbackEnding: 'provisional-end', minEvidence: 132, shortcutStartChoice: 'rank-now'},
  'detroid-ch22-integrative-project': {decisionNode: 'audit', strongEnding: 'integrated-end', fallbackEnding: 'restricted-end', minEvidence: 176, shortcutStartChoice: 'big-promise'},
  'detroid-ch23-unseen-transfer-case': {decisionNode: 'audit', strongEnding: 'transfer-end', fallbackEnding: 'conditional-end', minEvidence: 127, shortcutStartChoice: 'announce'},
  'detroid-ch24-development-plan': {decisionNode: 'review', strongEnding: 'planned-end', fallbackEnding: 'optional-end', minEvidence: 144, shortcutStartChoice: 'auto-level'},});

/** Choice ids the learner may take at the current node; unrestricted outside a gated decision. */
export function allowedChoiceIds(s: Scenario, state: State): string[] {
  const node = s.nodes.find(n => n.id === state.node);
  if (!node) return [];
  const gate = DETROID_ENDING_GATES[s.id];
  const all = node.choices.map(c => c.id);
  if (!gate || state.node !== gate.decisionNode || (state.metrics.evidence ?? 0) >= gate.minEvidence) return all;
  return node.choices.filter(c => c.next !== gate.strongEnding).map(c => c.id);
}
