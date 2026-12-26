import type {CompetencyEvidence} from '../competency-matrix.ts';
import {isValidated} from '../validated-evidence.ts';

/**
 * Garciloga Evolution · Frente 9 (SkillProof). Explicit classes so the UI never mixes a
 * simulation with a human validation or a formal certificate. Uses the existing isValidated
 * rule (manager/admin review, no critical errors) — no second validation policy.
 *  - simulation: Prisma/Detroid decisions. Never canonical evidence by itself.
 *  - learning_evidence: canonical evidence not (yet) reviewed by a person, or with critical errors.
 *  - human_validation: canonical evidence that isValidated() accepts. Only class eligible for SkillProof.
 *  - formal_certification: rows of the existing `certificates` table (counted, never inferred).
 */
export const EVIDENCE_CLASSES_CONTRACT_VERSION = 1 as const;
export type EvidenceClass = 'simulation' | 'learning_evidence' | 'human_validation' | 'formal_certification';
export const EVIDENCE_CLASS_ORDER: readonly EvidenceClass[] = ['simulation', 'learning_evidence', 'human_validation', 'formal_certification'];

export function classifyEvidence(e: CompetencyEvidence): Exclude<EvidenceClass, 'simulation' | 'formal_certification'> {
  return isValidated(e) ? 'human_validation' : 'learning_evidence';
}
export function skillProofEligible(e: CompetencyEvidence): boolean { return classifyEvidence(e) === 'human_validation'; }

export type EvidenceClassSummary = {
  contractVersion: typeof EVIDENCE_CLASSES_CONTRACT_VERSION;
  /** simulation is null when Prisma is not available to this person (never shown as 0). */
  counts: Record<Exclude<EvidenceClass, 'simulation'>, number> & {simulation: number | null};
  /** Independent cases (dedup by independent_key) that SkillProof may cite. */
  skillProofCases: number;
};
export function summarizeEvidenceClasses(input: {
  evidence: readonly CompetencyEvidence[]; completedSimulations: number | null; certificates: number;
}): EvidenceClassSummary {
  const nonNeg = (n: number) => Number.isSafeInteger(n) && n >= 0 ? n : 0;
  const counts: EvidenceClassSummary['counts'] = {simulation: input.completedSimulations === null ? null : nonNeg(input.completedSimulations), learning_evidence: 0, human_validation: 0,
    formal_certification: nonNeg(input.certificates)};
  const cases = new Set<string>();
  for (const e of input.evidence) {
    const c = classifyEvidence(e); counts[c]++;
    if (c === 'human_validation') cases.add(e.independent_key);
  }
  return {contractVersion: EVIDENCE_CLASSES_CONTRACT_VERSION, counts, skillProofCases: cases.size};
}
