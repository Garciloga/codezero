import {validateScenario, type Scenario, type Scene, type Choice} from './engine.ts';
import {auditScenarioForPublication} from './scenario-publication-audit.ts';

/**
 * Read-only, deterministic version-integrity check for the future Detroid editor.
 * A saved attempt is bound to its original scenario ID/version; callers MUST still
 * enforce that published versions are immutable in their repository transaction.
 * This module does not authorize, store, publish, or migrate anything.
 */
export type RevisionBlocker =
  | 'SCENARIO_ID_CHANGED'
  | 'VERSION_REGRESSION'
  | 'VERSION_REUSE_WITH_CHANGES';
export type RevisionWarning = 'VERSION_BUMP_WITHOUT_CHANGES';

export type RevisionDiff = {
  startChanged: boolean;
  initialMetricsChanged: boolean;
  nodeOrderChanged: boolean;
  nodeIdsAdded: string[];
  nodeIdsRemoved: string[];
  nodeIdsChanged: string[];
  nodeIdsWithFlowChanges: string[];
  nodeIdsWithMetricChanges: string[];
  nodeIdsWithCopyChanges: string[];
  otherScenarioFieldsChanged: boolean;
};

/** Canonical JSON comparison: key order is irrelevant, array order is not.
 * Reject non-JSON values, circular references and class instances rather than
 * silently ignoring future fields that must participate in version integrity.
 */
function canonical(value: unknown, visiting = new Set<object>()): string {
  if (value === null) return 'null';
  if (typeof value === 'string' || typeof value === 'boolean') return JSON.stringify(value);
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw Error('NON_JSON_SCENARIO_VALUE');
    return JSON.stringify(value);
  }
  if (typeof value !== 'object') throw Error('NON_JSON_SCENARIO_VALUE');
  if (visiting.has(value)) throw Error('CYCLIC_SCENARIO_VALUE');
  if (!Array.isArray(value) && ![Object.prototype, null].includes(Object.getPrototypeOf(value))) {
    throw Error('NON_JSON_SCENARIO_VALUE');
  }
  visiting.add(value);
  try {
    if (Array.isArray(value)) {
      if (Object.keys(value).length !== value.length) throw Error('NON_JSON_SCENARIO_VALUE');
      return '[' + value.map(item => canonical(item, visiting)).join(',') + ']';
    }
    const record = value as Record<string, unknown>;
    return '{' + Object.keys(record).sort().map(key =>
      JSON.stringify(key) + ':' + canonical(record[key], visiting)
    ).join(',') + '}';
  } finally {
    visiting.delete(value);
  }
}

const different = (a: unknown, b: unknown): boolean => canonical(a) !== canonical(b);
const fieldsExcept = (record: object, excluded: string[]): Record<string, unknown> => {
  const result: Record<string, unknown> = Object.create(null);
  for (const [key, value] of Object.entries(record)) if (!excluded.includes(key)) result[key] = value;
  return result;
};
const sortedIds = (values: Iterable<string>): string[] => [...values].sort();

function nodeDiff(previous: Scene, candidate: Scene) {
  const aChoices = new Map(previous.choices.map(choice => [choice.id, choice]));
  const bChoices = new Map(candidate.choices.map(choice => [choice.id, choice]));
  const choiceIds = new Set([...aChoices.keys(), ...bChoices.keys()]);
  let flow = previous.terminal !== candidate.terminal ||
    different(previous.choices.map(c => c.id), candidate.choices.map(c => c.id));
  let metrics = false;
  let copy = previous.title !== candidate.title;
  for (const choiceId of choiceIds) {
    const a: Choice | undefined = aChoices.get(choiceId);
    const b: Choice | undefined = bChoices.get(choiceId);
    if (!a || !b) { flow = true; continue; }
    if (a.next !== b.next) flow = true;
    if (different(a.delta, b.delta) || different(a.later ?? [], b.later ?? [])) metrics = true;
    if (a.label !== b.label) copy = true;
  }
  return {flow, metrics, copy};
}

export function auditScenarioRevision(previous: Scenario, candidate: Scenario) {
  validateScenario(previous);
  validateScenario(candidate);
  const previousContent = fieldsExcept(previous, ['version']);
  const candidateContent = fieldsExcept(candidate, ['version']);
  const contentChanged = different(previousContent, candidateContent);
  const blockers: RevisionBlocker[] = [];
  const warnings: RevisionWarning[] = [];
  if (previous.id !== candidate.id) blockers.push('SCENARIO_ID_CHANGED');
  if (candidate.version < previous.version) blockers.push('VERSION_REGRESSION');
  if (candidate.version === previous.version && contentChanged) blockers.push('VERSION_REUSE_WITH_CHANGES');
  if (candidate.version > previous.version && !contentChanged) warnings.push('VERSION_BUMP_WITHOUT_CHANGES');

  const prevNodes = new Map(previous.nodes.map(node => [node.id, node]));
  const nextNodes = new Map(candidate.nodes.map(node => [node.id, node]));
  const added = sortedIds([...nextNodes.keys()].filter(id => !prevNodes.has(id)));
  const removed = sortedIds([...prevNodes.keys()].filter(id => !nextNodes.has(id)));
  const changed: string[] = [], flow: string[] = [], metrics: string[] = [], copy: string[] = [];
  for (const [id, node] of prevNodes) {
    const other = nextNodes.get(id);
    if (!other || !different(node, other)) continue;
    changed.push(id);
    const category = nodeDiff(node, other);
    if (category.flow) flow.push(id);
    if (category.metrics) metrics.push(id);
    if (category.copy) copy.push(id);
  }
  const diff: RevisionDiff = {
    startChanged: previous.start !== candidate.start,
    initialMetricsChanged: different(previous.initial, candidate.initial),
    nodeOrderChanged: different(previous.nodes.map(n => n.id), candidate.nodes.map(n => n.id)),
    nodeIdsAdded: added,
    nodeIdsRemoved: removed,
    nodeIdsChanged: sortedIds(changed),
    nodeIdsWithFlowChanges: sortedIds(flow),
    nodeIdsWithMetricChanges: sortedIds(metrics),
    nodeIdsWithCopyChanges: sortedIds(copy),
    otherScenarioFieldsChanged: different(fieldsExcept(previous, ['id','version','start','initial','nodes']),
      fieldsExcept(candidate, ['id','version','start','initial','nodes'])),
  };
  // Valid new revisions must be distinct, monotonically versioned snapshots.
  // An unchanged same-version payload is a no-op, not a new publication event.
  return {
    kind: 'scenario_revision_audit' as const,
    scenario: previous.id,
    previousVersion: previous.version,
    candidateVersion: candidate.version,
    contentChanged,
    blockers,
    warnings,
    eligibleForNewReview: blockers.length === 0 && contentChanged && candidate.version > previous.version,
    diff,
  };
}

/** Advisory bundle for an authorized editor to inspect. Never publishes.
 * Must not be treated as an authorization or approval decision: repository
 * uniqueness, concurrency, tenant access, reviewer independence, rubric and
 * human sign-off must be checked separately before any state transition.
 */
export function previewScenarioRevision(previous: Scenario, candidate: Scenario) {
  const revision = auditScenarioRevision(previous, candidate);
  const editorial = auditScenarioForPublication(candidate);
  return {
    kind: 'scenario_revision_preview' as const,
    revision,
    editorial,
    readyForHumanReview: revision.eligibleForNewReview && !editorial.hasBlockingIssues,
    automaticallyPublished: false as const,
    requiresHumanApproval: true as const,
  };
}
