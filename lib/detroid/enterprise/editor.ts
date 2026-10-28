import { validateScenario, type Metrics, type Scenario } from '../engine.ts';
import { requireLaboratoryPermission } from './access.ts';
import type {
  EditorialRubric, LaboratoryAccessSource, ScenarioActor, ScenarioConstraint,
  ScopedResource, TemplateReference,
} from './contracts.ts';

/** The approved template comes from a trusted, scoped registry, never from a client assertion. */
export type ApprovedScenarioTemplate = {
  id: string;
  version: number;
  status: 'approved';
  scope: { kind: 'global' } | { kind: 'organization'; organizationId: string };
  scenario: Scenario;
};
export interface ApprovedTemplateRegistry {
  getApprovedTemplate(id: string, version: number): Promise<ApprovedScenarioTemplate | null>;
}

/** Metadata references Detroid's native scenario graph, without changing the engine format. */
export type EditorBindings = {
  nodeActors: Record<string, string[]>;
  /** Key is nodeId/choiceId; lists only constraints declared for this draft. */
  choiceConstraints: Record<string, string[]>;
};
export type ScenarioEditorInput = {
  organizationId: string;
  teamId?: string | null;
  id: string;
  version: number;
  templateId: string;
  templateVersion: number;
  scenario: Scenario;
  actors: ScenarioActor[];
  constraints: ScenarioConstraint[];
  rubrics: EditorialRubric[];
  bindings: EditorBindings;
  /** Assertion, not proof: every published revision still requires human editorial review. */
  sourceDeclaration: 'synthetic';
};
export type PreparedCorporateDraft = {
  organizationId: string;
  teamId: string | null;
  id: string;
  version: number;
  template: TemplateReference;
  scenario: Scenario;
  actors: ScenarioActor[];
  constraints: ScenarioConstraint[];
  rubrics: EditorialRubric[];
  bindings: EditorBindings;
  state: 'draft';
  syntheticAttestation: { claimedBy: string; verified: false; humanReviewRequired: true };
};

const ID = /^[a-zA-Z0-9_-]{1,100}$/;
const CONTACT = /(?:[^\s@]+@[^\s@]+\.[^\s@]+)|(?:https?:\/\/\S+)|(?:\+?\d[\d\s().-]{7,}\d)/iu;
const INVALID = 'INVALID_EDITOR_INPUT';
function invalid(): never { throw new Error(INVALID); }
function id(value: unknown): asserts value is string { if (typeof value !== 'string' || !ID.test(value)) invalid(); }
function text(value: unknown, max: number): string {
  if (typeof value !== 'string') invalid();
  const normalized = value.normalize('NFC').trim();
  if (!normalized || [...normalized].length > max || /[\p{Cc}\p{Cf}<>]/u.test(normalized) || CONTACT.test(normalized)) invalid();
  return normalized;
}
function array(value: unknown, max: number, min = 0): asserts value is unknown[] {
  if (!Array.isArray(value) || value.length < min || value.length > max) invalid();
}
function metrics(value: unknown, allowed: Set<string>, exact = false): Metrics {
  if (!value || typeof value !== 'object' || Array.isArray(value)) invalid();
  const entries = Object.entries(value);
  if (entries.length > 24 || (exact && entries.length !== allowed.size)) invalid();
  for (const [key, number] of entries) {
    if (!allowed.has(key) || typeof number !== 'number' || !Number.isFinite(number) || Math.abs(number) > 1_000_000) invalid();
  }
  return Object.fromEntries(entries) as Metrics;
}
function unique<T extends { id: string }>(items: T[]): void {
  if (new Set(items.map(item => item.id)).size !== items.length) invalid();
}
function references(value: unknown, allowed: Set<string>, max: number): string[] {
  array(value, max, 1);
  const checked = value.map(item => { id(item); if (!allowed.has(item)) invalid(); return item; });
  if (new Set(checked).size !== checked.length) invalid();
  return checked;
}

/** Canonicalize client-authored JSON. Unknown keys (e.g. scores/awards) never enter the draft. */
export function validateEditorContent(input: ScenarioEditorInput, approved: ApprovedScenarioTemplate): Omit<PreparedCorporateDraft, 'organizationId' | 'teamId' | 'template' | 'state' | 'syntheticAttestation'> {
  if (!input || typeof input !== 'object' || input.sourceDeclaration !== 'synthetic') invalid();
  id(input.id); id(input.templateId);
  if (!Number.isSafeInteger(input.version) || input.version < 1 || !Number.isSafeInteger(input.templateVersion) || input.templateVersion < 1) invalid();
  if (approved.id !== input.templateId || approved.version !== input.templateVersion || approved.status !== 'approved') throw new Error('TEMPLATE_UNAVAILABLE');
  validateScenario(approved.scenario);
  const trustedMetricKeys = new Set(Object.keys(approved.scenario.initial));
  if (trustedMetricKeys.size > 24) invalid();
  const raw = input.scenario;
  if (!raw || typeof raw !== 'object' || raw.id !== input.id || raw.version !== input.version || raw.start !== approved.scenario.start) invalid();
  array(raw.nodes, 80, 1);
  const scenario: Scenario = {
    id: input.id, version: input.version, start: approved.scenario.start,
    initial: metrics(raw.initial, trustedMetricKeys, true),
    nodes: raw.nodes.map(node => {
      if (!node || typeof node !== 'object') invalid();
      id(node.id);
      array(node.choices, 8);
      const choices = node.choices.map(choice => {
        if (!choice || typeof choice !== 'object') invalid();
        id(choice.id); id(choice.next);
        const later = choice.later;
        if (later !== undefined) array(later, 8);
        return {
          id: choice.id, label: text(choice.label, 400), next: choice.next,
          delta: metrics(choice.delta, trustedMetricKeys),
          ...(choice.minimumMetrics===undefined?{}:{minimumMetrics:metrics(choice.minimumMetrics,trustedMetricKeys)}),
          ...(later === undefined ? {} : { later: later!.map(event => {
            if (!event || typeof event !== 'object') invalid();
            id(event.at);
            return {at: event.at, delta: metrics(event.delta, trustedMetricKeys)};
          })}),
        };
      });
      return {id: node.id, title: text(node.title, 1600), terminal: node.terminal === true, choices};
    }),
  };
  // Retain the shared engine's native invalid-transition/cycle errors before
  // applying the stricter cross-front causal template rules.
  validateScenario(scenario); // existing deterministic Detroid graph validator
  // Reconcile approved template anchors with permitted editorial extensions.
  // An approved choice keeps its metrics and delayed rule prefix. Its target
  // may be rerouted only through NEW intermediate nodes, and every resulting
  // path must eventually reach the original approved target. Existing targets
  // cannot be swapped: that silently changes the template's causal contract.
  const sameDelta = (a: Metrics, b: Metrics) => {
    const aKeys = Object.keys(a), bKeys = Object.keys(b);
    return aKeys.length === bKeys.length && aKeys.every(key => Object.hasOwn(b,key) && a[key] === b[key]);
  };
  const byId = new Map(scenario.nodes.map(node => [node.id,node]));
  const approvedIds = new Set(approved.scenario.nodes.map(node => node.id));
  const preservesDestination = (actual: string, expected: string, visited = new Set<string>()): boolean => {
    if (actual === expected) return true;
    if (approvedIds.has(actual) || visited.has(actual)) return false;
    const node = byId.get(actual);
    if (!node || node.terminal || node.choices.length === 0) return false;
    const nextVisited = new Set(visited);
    nextVisited.add(actual);
    return node.choices.every(choice => preservesDestination(choice.next,expected,nextVisited));
  };
  for (const node of approved.scenario.nodes) {
    const draftNode = byId.get(node.id);
    if (!draftNode || Boolean(draftNode.terminal) !== Boolean(node.terminal)) invalid();
    for (const approvedChoice of node.choices) {
      const draftChoice = draftNode.choices.find(choice => choice.id === approvedChoice.id);
      if (!draftChoice || !preservesDestination(draftChoice.next,approvedChoice.next) ||
          !sameDelta(draftChoice.delta,approvedChoice.delta)||
          !sameDelta(draftChoice.minimumMetrics??{},approvedChoice.minimumMetrics??{})) invalid();
      const earlier = approvedChoice.later ?? [], actual = draftChoice.later ?? [];
      // Additional delayed observations are allowed at draft stage only if the
      // engine's reachability rule accepts them; existing effects stay immutable.
      if (actual.length < earlier.length || earlier.some((effect,index) =>
        effect.at !== actual[index]?.at || !sameDelta(effect.delta,actual[index].delta))) invalid();
    }
  }
  // A later effect cannot target a sibling branch or an already-passed node.
  const nodes = new Map(scenario.nodes.map(node => [node.id, node]));
  for (const node of scenario.nodes) for (const choice of node.choices) {
    const reachable = new Set<string>();
    const todo = [choice.next];
    while (todo.length) {
      const current = todo.pop()!;
      if (reachable.has(current)) continue;
      reachable.add(current);
      for (const next of nodes.get(current)!.choices) todo.push(next.next);
    }
    for (const effect of choice.later ?? []) if (!reachable.has(effect.at)) invalid();
  }
  array(input.actors, 20, 1);
  const actors = input.actors.map(actor => {
    if (!actor || typeof actor !== 'object') invalid();
    id(actor.id);
    return {id: actor.id, fictionalRole: text(actor.fictionalRole, 120), goal: text(actor.goal, 500)};
  });
  unique(actors);
  array(input.constraints, 30);
  const constraints = input.constraints.map(constraint => {
    if (!constraint || typeof constraint !== 'object') invalid();
    id(constraint.id);
    return {id: constraint.id, description: text(constraint.description, 500)};
  });
  unique(constraints);
  array(input.rubrics, 16, 1);
  const rubrics = input.rubrics.map(rubric => {
    if (!rubric || typeof rubric !== 'object' || rubric.requiresHumanReview !== true) invalid();
    id(rubric.id);
    return {id: rubric.id, criterion: text(rubric.criterion, 400), evidenceToReview: text(rubric.evidenceToReview, 500), requiresHumanReview: true as const};
  });
  unique(rubrics);
  if (!input.bindings || typeof input.bindings !== 'object') invalid();
  const actorIds = new Set(actors.map(actor => actor.id));
  const constraintIds = new Set(constraints.map(item => item.id));
  const nodeIds = new Set(scenario.nodes.map(node => node.id));
  const choiceIds = new Set(scenario.nodes.flatMap(node => node.choices.map(choice => node.id + '/' + choice.id)));
  const nodeActors = Object.create(null) as Record<string, string[]>;
  const choiceConstraints = Object.create(null) as Record<string, string[]>;
  for (const [key, values] of Object.entries(input.bindings.nodeActors ?? {})) {
    if (!nodeIds.has(key)) invalid();
    nodeActors[key] = references(values, actorIds, 20);
  }
  for (const [key, values] of Object.entries(input.bindings.choiceConstraints ?? {})) {
    if (!choiceIds.has(key)) invalid();
    choiceConstraints[key] = references(values, constraintIds, 30);
  }
  if (!(scenario.start in nodeActors)) invalid();
  return {id: input.id, version: input.version, scenario, actors, constraints, rubrics, bindings: {nodeActors, choiceConstraints}};
}

/** Preparation only; no database write or publication, and never a substitute for DB RLS. */
export async function prepareCorporateScenarioDraft(
  actorId: string,
  resource: ScopedResource,
  input: ScenarioEditorInput,
  dependencies: { access: LaboratoryAccessSource; templates: ApprovedTemplateRegistry },
): Promise<PreparedCorporateDraft> {
  // The resource is resolved by the trusted server and is checked before reading a template.
  await requireLaboratoryPermission(dependencies.access, actorId, resource, 'edit');
  if (input?.organizationId !== resource.organizationId || (input.teamId ?? null) !== (resource.teamId ?? null)) throw new Error('NOT_FOUND');
  id(input.templateId);
  if (!Number.isSafeInteger(input.templateVersion) || input.templateVersion < 1) invalid();
  const approved = await dependencies.templates.getApprovedTemplate(input.templateId, input.templateVersion);
  if (!approved || approved.id !== input.templateId || approved.version !== input.templateVersion || approved.status !== 'approved' ||
      (approved.scope.kind !== 'global' && (approved.scope.kind !== 'organization' || approved.scope.organizationId !== resource.organizationId))) {
    throw new Error('TEMPLATE_UNAVAILABLE');
  }
  // Prevent registry fixtures or adapters from injecting an invalid approved scenario.
  const clean = validateEditorContent(input, approved);
  return {
    organizationId: resource.organizationId, teamId: resource.teamId ?? null,
    ...clean, template: {id: approved.id, version: approved.version, approved: true},
    state: 'draft',
    syntheticAttestation: {claimedBy: actorId, verified: false, humanReviewRequired: true},
  };
}
