import {COMPETENCIES, type CompetencyKey} from '../competency-matrix.ts';
import {replay, type Scenario} from './engine.ts';
import type {Attempt} from './attempt-service.ts';

/** Trusted, versioned editorial correspondence, never request JSON or scores. */
export type EvidenceMapping = {
  scenarioId: string; scenarioVersion: number; caseFamilyKey: string; rubricVersion: string;
  links: {nodeId: string; criterionKey: string; competencies: CompetencyKey[]}[];
};
const identifier = (value: unknown): value is string => typeof value === 'string' && /^[a-zA-Z0-9_-]{1,100}$/.test(value);

export function validateEvidenceMapping(scenario: Scenario, mapping: EvidenceMapping) {
  if (!mapping || mapping.scenarioId !== scenario.id || mapping.scenarioVersion !== scenario.version
    || !identifier(mapping.caseFamilyKey) || !identifier(mapping.rubricVersion) || !Array.isArray(mapping.links)) throw Error('INVALID_EVIDENCE_MAPPING');
  const decisions = scenario.nodes.filter(n => !n.terminal);
  const nodeIds = new Set(mapping.links.map(link => link?.nodeId));
  if (mapping.links.length !== decisions.length || nodeIds.size !== decisions.length
    || decisions.some(node => !nodeIds.has(node.id))) throw Error('INVALID_EVIDENCE_MAPPING');
  for (const link of mapping.links) {
    if (!identifier(link.criterionKey) || !Array.isArray(link.competencies)
      || link.competencies.length < 1 || link.competencies.length > 3
      || new Set(link.competencies).size !== link.competencies.length
      || link.competencies.some(key => !Object.hasOwn(COMPETENCIES,key))) throw Error('INVALID_EVIDENCE_MAPPING');
  }
}

/** Read-only proposal from committed evaluated commands, after live access.
 * No academic score, no writes, no adaptation of hypothetical exploration.
 * A future writer must reauthorize, review and reconcile academic source FKs.
 */
export function proposeDecisionEvidence(attempt: Attempt, scenario: Scenario, mapping: EvidenceMapping) {
  if (!identifier(attempt.id) || !attempt.ownerId?.trim()
    || (attempt.organizationId !== null && !attempt.organizationId?.trim())
    || attempt.scenarioId !== scenario.id || attempt.scenarioVersion !== scenario.version) throw Error('INVALID_EVIDENCE_SOURCE');
  const state = replay(scenario,attempt.commands);
  if (!state.finished) throw Error('ATTEMPT_NOT_FINISHED');
  validateEvidenceMapping(scenario,mapping);
  const links = new Map(mapping.links.map(link => [link.nodeId,link]));
  // Deliberately independent of attempt, retry, scene and rubric version:
  // editorial case-family identity controls diversity across repeat attempts.
  const independentKey = JSON.stringify(['detroid-case',attempt.ownerId,attempt.organizationId,mapping.caseFamilyKey]);
  const candidates = state.events.flatMap(event => {
    const link = links.get(event.node)!;
    return link.competencies.map(competencyKey => ({
      candidateKey:JSON.stringify(['detroid-decision',attempt.ownerId,attempt.organizationId,attempt.id,
        scenario.id,scenario.version,event.requestId,competencyKey,mapping.rubricVersion]),
      sourceType:'detroid_decision' as const,
      subjectUserId:attempt.ownerId, organizationId:attempt.organizationId,
      attemptId:attempt.id, scenarioId:scenario.id, scenarioVersion:scenario.version,
      sourceEventId:event.requestId, eventSequence:event.sequence, causalNodeRef:event.node,
      competencyKey, criterionKey:link.criterionKey, rubricVersion:mapping.rubricVersion,
      independentKey, assistance:event.assistance,
      evidenceKind:'decision_observation' as const,
      reviewState:'pending_human_review' as const,
      // The persisted Command has no observation timestamp. Never substitute
      // read time for it, or use an unknown date to award recency/sustained skill.
      observedAt:null, validatedLevel:null, provisionalLevel:null,
    }));
  });
  return {attemptId:attempt.id,revision:attempt.revision,requiresReview:true as const,
    grantsValidatedCompetency:false as const,candidates};
}
