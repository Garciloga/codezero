/**
 * Read-only cross-journal compatibility checks for the Frente 6 handoff.
 * This is NOT a permission check, a database adapter, or an RLS certificate.
 * Adapters must separately authenticate, authorize, hash-verify and transact.
 */
export type LineageFailure =
  | 'MALFORMED_INPUT' | 'SCENARIO_SCOPE_MISMATCH' | 'SCENARIO_VERSION_MISMATCH'
  | 'SCENARIO_NOT_APPROVED' | 'SCENARIO_HASH_MISMATCH'
  | 'ASSIGNMENT_SCOPE_MISMATCH' | 'INVALID_SEATS' | 'INVALID_DECISIONS'
  | 'EVALUATION_SCOPE_MISMATCH' | 'EVALUATION_REQUIRES_CLOSURE'
  | 'INVALID_SUBMISSIONS' | 'INVALID_REVIEW_RUBRICS';

export type LineageCheck = {
  status: 'compatible' | 'blocked';
  failures: LineageFailure[];
  /** No identifiers, raw counts or individual submissions in this output. */
};

type JsonRecord = Record<string, unknown>;
const record = (v: unknown): v is JsonRecord => v !== null && typeof v === 'object' && !Array.isArray(v);
const array = (v: unknown): v is unknown[] => Array.isArray(v);
const id = (v: unknown): v is string => typeof v === 'string' && /^[a-zA-Z0-9_-]{1,100}$/.test(v) && !['__proto__','constructor','prototype'].includes(v);
const hash = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f]{64}$/.test(v);
const number = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v >= 1;
/** Reflect the native evaluation service's acceptance envelope when inspecting stored evidence. */
const CONTACT = /(?:[^\s@]+@[^\s@]+\.[^\s@]+)|(?:https?:\/\/\S+)|(?:\+?\d[\d\s().-]{7,}\d)/iu;
const validEvidenceText = (v: unknown): v is string =>
  typeof v === 'string' && [...v.normalize('NFC').trim()].length >= 20 &&
  [...v.normalize('NFC').trim()].length <= 3000 &&
  !/[\p{Cc}\p{Cf}<>]/u.test(v) && !CONTACT.test(v);
/** Same text and catalog-reference envelope as corporateEvaluationService.reviewPayload. */
const validReviewText = (v: unknown, min: number, max: number): v is string =>
  typeof v === 'string' && [...v.normalize('NFC').trim()].length >= min &&
  [...v.normalize('NFC').trim()].length <= max &&
  !/[\p{Cc}\p{Cf}<>]/u.test(v) && !CONTACT.test(v);
const validReviewPayload = (review: JsonRecord): boolean => {
  if (!validReviewText(review.notes,20,1200) || !array(review.learningNotes) ||
      review.learningNotes.length > 8 || !review.learningNotes.every(note=>validReviewText(note,12,600)) ||
      !array(review.developmentActions) || review.developmentActions.length > 8) return false;
  const used = new Set<string>();
  for (const action of review.developmentActions) {
    if (!record(action) || !id(action.activityKey) || used.has(action.activityKey) ||
        !validReviewText(action.rationale,12,500)) return false;
    used.add(action.activityKey);
  }
  return true;
};
const sortUniq = (a: LineageFailure[]) => [...new Set(a)].sort();
const finish = (failures: LineageFailure[]): LineageCheck => {
  const unique = sortUniq(failures);
  return {status: unique.length ? 'blocked' : 'compatible', failures: unique};
};

/** Accept untrusted records only for compatibility inspection, not authorization. */
export function inspectCorporateLineage(input: unknown): LineageCheck {
  if (!record(input) || !record(input.editorial) || !record(input.assignment)) return finish(['MALFORMED_INPUT']);
  const editorial = input.editorial, team = input.assignment;
  const content = editorial.content;
  const failures: LineageFailure[] = [];
  if (!record(content) || !record(content.scenario) || !array(content.actors) || !record(content.bindings) ||
      !array(content.rubrics) || !array(team.seats) || !array(team.decisions)) return finish(['MALFORMED_INPUT']);
  if (!id(team.organizationId) || !id(team.teamId) || !id(team.assignmentId) ||
      !id(team.scenarioId) || !number(team.scenarioVersion) || !number(team.revision) ||
      !id(content.organizationId) || !id(content.teamId) || !id(content.id)) return finish(['MALFORMED_INPUT']);
  if (editorial.state !== 'published' && editorial.state !== 'archived' ||
      !record(editorial.review) || editorial.review.decision !== 'approve' || editorial.review.privacyReviewed !== true ||
      typeof editorial.publishedAt !== 'string' || !editorial.publishedAt) failures.push('SCENARIO_NOT_APPROVED');
  if (content.organizationId !== team.organizationId || content.teamId !== team.teamId) failures.push('SCENARIO_SCOPE_MISMATCH');
  if (content.id !== team.scenarioId || content.scenario.id !== team.scenarioId ||
      editorial.version !== team.scenarioVersion || content.version !== team.scenarioVersion ||
      content.scenario.version !== team.scenarioVersion) failures.push('SCENARIO_VERSION_MISMATCH');
  if (!hash(editorial.contentHash) || !hash(team.scenarioHash) || editorial.contentHash !== team.scenarioHash) failures.push('SCENARIO_HASH_MISMATCH');
  if (!['pending','active','closed'].includes(String(team.status))) failures.push('MALFORMED_INPUT');
  const actors = new Set<string>();
  for (const actor of content.actors) {
    if (!record(actor) || !id(actor.id) || actors.has(actor.id)) failures.push('INVALID_SEATS');
    else actors.add(actor.id);
  }
  const seats = new Map<string,string>(), seatActors = new Set<string>();
  if (team.seats.length < 2 || team.seats.length > 20) failures.push('INVALID_SEATS');
  for (const seat of team.seats) {
    if (!record(seat) || !id(seat.userId) || !id(seat.fictionalActorId) ||
        seats.has(seat.userId) || seatActors.has(seat.fictionalActorId) || !actors.has(seat.fictionalActorId)) {
      failures.push('INVALID_SEATS'); continue;
    }
    seats.set(seat.userId, seat.fictionalActorId); seatActors.add(seat.fictionalActorId);
  }
  const commands = new Set<string>();
  for (const decision of team.decisions) {
    if (!record(decision) || !id(decision.userId) || !seats.has(decision.userId) ||
        !record(decision.command) || !id(decision.command.requestId) || commands.has(decision.command.requestId)) {
      failures.push('INVALID_DECISIONS'); continue;
    }
    commands.add(decision.command.requestId);
  }
  if (input.evaluation === null || input.evaluation === undefined) return finish(failures);
  const evaluation = input.evaluation;
  if (!record(evaluation) || !array(evaluation.submissions)) return finish([...failures,'MALFORMED_INPUT']);
  if (evaluation.organizationId !== team.organizationId || evaluation.teamId !== team.teamId ||
      evaluation.assignmentId !== team.assignmentId) failures.push('EVALUATION_SCOPE_MISMATCH');
  if (team.status !== 'closed') failures.push('EVALUATION_REQUIRES_CLOSURE');
  if (evaluation.submissions.length === 0) failures.push('INVALID_SUBMISSIONS');
  const rubricIds = new Set<string>();
  for (const rubric of content.rubrics) {
    if (!record(rubric) || !id(rubric.id) || rubric.requiresHumanReview !== true || rubricIds.has(rubric.id)) {
      failures.push('INVALID_REVIEW_RUBRICS'); continue;
    }
    rubricIds.add(rubric.id);
  }
  const submittedUsers = new Set<string>();
  for (const submission of evaluation.submissions) {
    if (!record(submission) || !id(submission.participantId) || !seats.has(submission.participantId) ||
        submittedUsers.has(submission.participantId) || !['submitted','needs_changes','reviewed'].includes(String(submission.status)) ||
        !array(submission.deliverables) || submission.deliverables.length < 1 || submission.deliverables.length > 8) {failures.push('INVALID_SUBMISSIONS'); continue;}
    submittedUsers.add(submission.participantId);
    const ownDecisions = new Set<number>();
    for (const [i,decision] of team.decisions.entries()) if (record(decision) && decision.userId === submission.participantId) ownDecisions.add(i+1);
    const deliverableIds = new Set<string>();
    for (const deliverable of submission.deliverables) {
      if (!record(deliverable) || !id(deliverable.id) || deliverableIds.has(deliverable.id) ||
          (typeof deliverable.kind !== 'string' || !['analysis','reflection','action_plan'].includes(deliverable.kind)) || !validEvidenceText(deliverable.body) ||
          !array(deliverable.decisionSequences) || deliverable.decisionSequences.length > 25 ||
          deliverable.decisionSequences.some(sequence => !number(sequence) || !ownDecisions.has(sequence)) ||
          new Set(deliverable.decisionSequences).size !== deliverable.decisionSequences.length) {
        failures.push('INVALID_SUBMISSIONS'); continue;
      }
      deliverableIds.add(deliverable.id);
    }
    if (submission.status === 'reviewed' || submission.status === 'needs_changes') {
      if (!record(submission.review) || submission.review.outcome !== submission.status ||
          !id(submission.review.reviewerId) || submission.review.reviewerId === submission.participantId ||
          !array(submission.review.rubricFindings) || !validReviewPayload(submission.review)) {
        failures.push('INVALID_REVIEW_RUBRICS');continue;
      }
      const findings = submission.review.rubricFindings;
      const actual = findings.map(f => record(f) ? f.rubricId : null);
      if (actual.length !== rubricIds.size || new Set(actual).size !== rubricIds.size ||
          actual.some(x=>!id(x) || !rubricIds.has(x)) ||
          findings.some(f=>!record(f) || !['supported','partial','not_supported'].includes(String(f.finding)) ||
            !validReviewText(f.observation,12,800))) failures.push('INVALID_REVIEW_RUBRICS');
    } else if (submission.status === 'submitted' && submission.review !== null) {
      failures.push('INVALID_SUBMISSIONS');
    }
  }
  return finish(failures);
}
