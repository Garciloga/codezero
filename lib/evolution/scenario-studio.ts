import {replay, validateScenario, type Metrics, type Scenario, type Scene} from '../detroid/engine.ts';
import {validateEditorContent, type ApprovedScenarioTemplate, type ScenarioEditorInput} from '../detroid/enterprise/editor.ts';
import type {ManagementCommand} from '../detroid/enterprise/management.ts';

/**
 * Garciloga Evolution · Frente 5 (Prisma Scenario Studio).
 * A visual front-end for the EXISTING corporate editorial flow (lib/detroid/enterprise:
 * editor.ts → versioning.ts → management API). It adds no storage, no second validator and
 * no publication path: every save is the existing `scenario/save` ManagementCommand, and the
 * server re-runs validateEditorContent, permissions, review and publication rules.
 * What it adds: friendly per-node diagnostics, a layered layout, pure edit operations and a
 * local preview that plays the draft with the canonical engine.
 */
export type StudioDraft = Omit<ScenarioEditorInput, 'organizationId' | 'teamId'>;
export type IssueCode = 'DUPLICATE_ID' | 'INVALID_ID' | 'MISSING_TARGET' | 'UNREACHABLE' | 'CYCLE' | 'DEAD_END' | 'TERMINAL_WITH_CHOICES' |
  'NO_ENDING' | 'EMPTY_TEXT' | 'CONTACT_DATA' | 'TOO_MANY_CHOICES' | 'TEMPLATE_ANCHOR' | 'LATER_UNREACHABLE' | 'START_ACTOR' | 'CONTRACT' | 'ROLE_COVERAGE';
export type Issue = {code: IssueCode; node?: string; choice?: string};
/** Warnings do not block a save; ROLE_COVERAGE matters only for cooperative (team) missions. */
export type Diagnostics = {issues: Issue[]; warnings: Issue[]; ok: boolean; stats: {nodes: number; choices: number; endings: number; delayed: number; depth: number}};

const ID = /^[a-zA-Z0-9_-]{1,100}$/;
const CONTACT = /(?:[^\s@]+@[^\s@]+\.[^\s@]+)|(?:https?:\/\/\S+)|(?:\+?\d[\d\s().-]{7,}\d)/iu;
const clone = <T,>(v: T): T => structuredClone(v);

export function draftFromTemplate(template: ApprovedScenarioTemplate, id: string): StudioDraft {
  if (!ID.test(id)) throw new Error('INVALID_STUDIO_ID');
  const scenario = clone(template.scenario);
  return {id, version: 1, templateId: template.id, templateVersion: template.version, sourceDeclaration: 'synthetic',
    scenario: {...scenario, id, version: 1},
    actors: [{id: 'lead', fictionalRole: 'Cliente', goal: 'Resolver el problema con criterio'}],
    constraints: [], rubrics: [{id: 'criterion-1', criterion: 'Justifica sus decisiones con información del caso', evidenceToReview: 'Justificaciones registradas', requiresHumanReview: true}],
    bindings: {nodeActors: {[scenario.start]: ['lead']}, choiceConstraints: {}}};
}

function reach(nodes: Map<string, Scene>, from: string): Set<string> {
  const seen = new Set<string>(), todo = [from];
  while (todo.length) { const k = todo.pop()!; if (seen.has(k) || !nodes.has(k)) continue; seen.add(k); for (const c of nodes.get(k)!.choices) todo.push(c.next); }
  return seen;
}
/** Longest-path depth from start (cycles ignored), used for layout and stats. */
function depths(s: Scenario): Map<string, number> {
  const nodes = new Map(s.nodes.map(n => [n.id, n])), depth = new Map<string, number>([[s.start, 0]]);
  const order: string[] = [], mark = new Set<string>(), stack = new Set<string>();
  const visit = (k: string) => { if (mark.has(k) || stack.has(k) || !nodes.has(k)) return; stack.add(k); for (const c of nodes.get(k)!.choices) visit(c.next); stack.delete(k); mark.add(k); order.push(k); };
  visit(s.start);
  for (const k of order.reverse()) for (const c of nodes.get(k)!.choices) if (nodes.has(c.next) && mark.has(c.next)) depth.set(c.next, Math.max(depth.get(c.next) ?? 0, (depth.get(k) ?? 0) + 1));
  return depth;
}

/** Friendly, located issues. `ok` additionally requires the server's own validateEditorContent to accept the draft. */
export function diagnose(draft: StudioDraft, template: ApprovedScenarioTemplate): Diagnostics {
  const s = draft.scenario, issues: Issue[] = [];
  const ids = s.nodes.map(n => n.id), nodes = new Map(s.nodes.map(n => [n.id, n]));
  ids.forEach((id, i) => { if (!ID.test(id)) issues.push({code: 'INVALID_ID', node: id}); if (ids.indexOf(id) !== i) issues.push({code: 'DUPLICATE_ID', node: id}); });
  for (const n of s.nodes) {
    if (!n.title?.trim()) issues.push({code: 'EMPTY_TEXT', node: n.id}); else if (CONTACT.test(n.title)) issues.push({code: 'CONTACT_DATA', node: n.id});
    if (n.terminal && n.choices.length) issues.push({code: 'TERMINAL_WITH_CHOICES', node: n.id});
    if (!n.terminal && !n.choices.length) issues.push({code: 'DEAD_END', node: n.id});
    if (n.choices.length > 8) issues.push({code: 'TOO_MANY_CHOICES', node: n.id});
    const cids = n.choices.map(c => c.id);
    for (const c of n.choices) {
      if (!ID.test(c.id) || cids.indexOf(c.id) !== cids.lastIndexOf(c.id)) issues.push({code: 'DUPLICATE_ID', node: n.id, choice: c.id});
      if (!nodes.has(c.next)) issues.push({code: 'MISSING_TARGET', node: n.id, choice: c.id});
      if (!c.label?.trim()) issues.push({code: 'EMPTY_TEXT', node: n.id, choice: c.id}); else if (CONTACT.test(c.label)) issues.push({code: 'CONTACT_DATA', node: n.id, choice: c.id});
      const ahead = reach(nodes, c.next);
      for (const l of c.later ?? []) if (!ahead.has(l.at)) issues.push({code: 'LATER_UNREACHABLE', node: n.id, choice: c.id});
    }
  }
  const reachable = reach(nodes, s.start);
  for (const id of ids) if (!reachable.has(id)) issues.push({code: 'UNREACHABLE', node: id});
  const stack = new Set<string>(), done = new Set<string>();
  const cyc = (k: string): string | null => { if (stack.has(k)) return k; if (done.has(k) || !nodes.has(k)) return null; stack.add(k);
    for (const c of nodes.get(k)!.choices) { const hit = cyc(c.next); if (hit) return hit; } stack.delete(k); done.add(k); return null; };
  const loop = cyc(s.start); if (loop) issues.push({code: 'CYCLE', node: loop});
  if (![...reachable].some(k => nodes.get(k)!.terminal)) issues.push({code: 'NO_ENDING'});
  for (const a of template.scenario.nodes) {
    const d = nodes.get(a.id);
    if (!d || !!d.terminal !== !!a.terminal || a.choices.some(ac => !d.choices.some(dc => dc.id === ac.id))) issues.push({code: 'TEMPLATE_ANCHOR', node: a.id});
  }
  if (!(draft.bindings.nodeActors[s.start]?.length)) issues.push({code: 'START_ACTOR', node: s.start});
  let contract = true;
  try { validateEditorContent({...draft, organizationId: 'studio'}, template); } catch { contract = false; }
  if (!contract && !issues.length) issues.push({code: 'CONTRACT'});
  const d = depths(s);
  const warnings: Issue[] = s.nodes.filter(n => !n.terminal && !draft.bindings.nodeActors[n.id]?.length).map(n => ({code: 'ROLE_COVERAGE' as const, node: n.id}));
  return {issues, warnings, ok: contract && issues.length === 0, stats: {nodes: s.nodes.length, choices: s.nodes.reduce((n, x) => n + x.choices.length, 0),
    endings: s.nodes.filter(n => n.terminal).length, delayed: s.nodes.reduce((n, x) => n + x.choices.reduce((m, c) => m + (c.later?.length ?? 0), 0), 0),
    depth: Math.max(0, ...d.values())}};
}

export type LayoutNode = {id: string; x: number; y: number; terminal: boolean; anchored: boolean; orphan: boolean};
export function layout(s: Scenario, template: ApprovedScenarioTemplate): {nodes: LayoutNode[]; edges: {from: string; to: string; choice: string}[]; width: number; height: number} {
  const d = depths(s), anchored = new Set(template.scenario.nodes.map(n => n.id));
  const cols = new Map<number, string[]>();
  const maxDepth = Math.max(0, ...d.values());
  for (const n of s.nodes) { const col = d.get(n.id) ?? maxDepth + 1; cols.set(col, [...(cols.get(col) ?? []), n.id]); }
  const X = 220, Y = 110, pos = new Map<string, {x: number; y: number}>();
  for (const [col, list] of cols) list.forEach((id, row) => pos.set(id, {x: 40 + col * X, y: 40 + row * Y}));
  return {nodes: s.nodes.map(n => ({id: n.id, ...pos.get(n.id)!, terminal: !!n.terminal, anchored: anchored.has(n.id), orphan: !d.has(n.id)})),
    edges: s.nodes.flatMap(n => n.choices.filter(c => pos.has(c.next)).map(c => ({from: n.id, to: c.next, choice: c.id}))),
    width: 40 + (Math.max(...cols.keys()) + 1) * X, height: 40 + Math.max(...[...cols.values()].map(l => l.length)) * Y};
}

// ---- Pure edit operations (template anchors stay intact: only extensions are removable) ----
const freshId = (taken: Set<string>, base: string) => { let i = 1; while (taken.has(base + i)) i++; return base + i; };
export function addNode(draft: StudioDraft, title: string, terminal = false): {draft: StudioDraft; id: string} {
  const next = clone(draft), id = freshId(new Set(next.scenario.nodes.map(n => n.id)), 'scene-');
  next.scenario.nodes.push({id, title, terminal, choices: []});
  return {draft: next, id};
}
export function addChoice(draft: StudioDraft, nodeId: string, target: string, label: string, delta: Metrics = {}): StudioDraft {
  const next = clone(draft), node = next.scenario.nodes.find(n => n.id === nodeId);
  if (!node || node.terminal) throw new Error('INVALID_STUDIO_EDIT');
  node.choices.push({id: freshId(new Set(node.choices.map(c => c.id)), 'option-'), label, next: target, delta});
  return next;
}
export function updateNode(draft: StudioDraft, nodeId: string, patch: {title?: string; terminal?: boolean}): StudioDraft {
  const next = clone(draft), node = next.scenario.nodes.find(n => n.id === nodeId);
  if (!node) throw new Error('INVALID_STUDIO_EDIT');
  if (patch.title !== undefined) node.title = patch.title;
  if (patch.terminal !== undefined) { node.terminal = patch.terminal; if (patch.terminal) node.choices = []; }
  return next;
}
export function updateChoice(draft: StudioDraft, template: ApprovedScenarioTemplate, nodeId: string, choiceId: string,
  patch: {label?: string; next?: string; delta?: Metrics; later?: {at: string; delta: Metrics}[]}): StudioDraft {
  const next = clone(draft), choice = next.scenario.nodes.find(n => n.id === nodeId)?.choices.find(c => c.id === choiceId);
  if (!choice) throw new Error('INVALID_STUDIO_EDIT');
  const anchored = template.scenario.nodes.find(n => n.id === nodeId)?.choices.some(c => c.id === choiceId);
  // Anchored choices: text may change, causal contract (delta/later prefix) may not — the server enforces it too.
  if (anchored && (patch.delta || patch.later)) throw new Error('TEMPLATE_ANCHOR');
  Object.assign(choice, patch);
  return next;
}
export function removeNode(draft: StudioDraft, template: ApprovedScenarioTemplate, nodeId: string): StudioDraft {
  if (template.scenario.nodes.some(n => n.id === nodeId)) throw new Error('TEMPLATE_ANCHOR');
  const next = clone(draft);
  next.scenario.nodes = next.scenario.nodes.filter(n => n.id !== nodeId);
  for (const n of next.scenario.nodes) n.choices = n.choices.filter(c => c.next !== nodeId).map(c => ({...c, later: c.later?.filter(l => l.at !== nodeId)}));
  delete next.bindings.nodeActors[nodeId];
  return next;
}
export function setNodeActors(draft: StudioDraft, nodeId: string, actors: string[]): StudioDraft {
  const next = clone(draft);
  if (!next.scenario.nodes.some(n => n.id === nodeId) || actors.some(a => !next.actors.some(x => x.id === a))) throw new Error('INVALID_STUDIO_EDIT');
  if (actors.length) next.bindings.nodeActors[nodeId] = [...new Set(actors)]; else delete next.bindings.nodeActors[nodeId];
  return next;
}
export function upsertActor(draft: StudioDraft, actor: {id: string; fictionalRole: string; goal: string}): StudioDraft {
  if (!ID.test(actor.id)) throw new Error('INVALID_STUDIO_EDIT');
  const next = clone(draft), i = next.actors.findIndex(a => a.id === actor.id);
  if (i < 0) next.actors.push({...actor}); else next.actors[i] = {...actor};
  return next;
}
export function removeChoice(draft: StudioDraft, template: ApprovedScenarioTemplate, nodeId: string, choiceId: string): StudioDraft {
  if (template.scenario.nodes.find(n => n.id === nodeId)?.choices.some(c => c.id === choiceId)) throw new Error('TEMPLATE_ANCHOR');
  const next = clone(draft), node = next.scenario.nodes.find(n => n.id === nodeId);
  if (node) node.choices = node.choices.filter(c => c.id !== choiceId);
  delete next.bindings.choiceConstraints[nodeId + '/' + choiceId];
  return next;
}

/** Rebuild an editable draft from a saved editorial version (GET kind=scenario). Never trusts it: diagnose() and the server re-validate. */
export function draftFromSaved(content: unknown): StudioDraft | null {
  const c = (content && typeof content === 'object' ? content : null) as Record<string, any> | null;
  if (!c || !ID.test(String(c.id)) || !Number.isSafeInteger(c.version) || !c.template || !ID.test(String(c.template.id)) || !Number.isSafeInteger(c.template.version) ||
    !c.scenario || !Array.isArray(c.scenario.nodes) || !Array.isArray(c.actors) || !Array.isArray(c.constraints) || !Array.isArray(c.rubrics) || !c.bindings) return null;
  return clone({id: c.id, version: c.version, templateId: c.template.id, templateVersion: c.template.version, sourceDeclaration: 'synthetic' as const,
    scenario: c.scenario, actors: c.actors, constraints: c.constraints, rubrics: c.rubrics,
    bindings: {nodeActors: c.bindings.nodeActors ?? {}, choiceConstraints: c.bindings.choiceConstraints ?? {}}});
}
/** Scenes reachable after a choice: the only valid targets for a delayed consequence (same rule as the server). */
export function delayedTargets(s: Scenario, next: string): string[] {
  return [...reach(new Map(s.nodes.map(n => [n.id, n])), next)];
}
/** Add a delayed consequence to a NEW (non-template) choice. Template anchors keep their effects. */
export function addDelayed(draft: StudioDraft, template: ApprovedScenarioTemplate, nodeId: string, choiceId: string, at: string, delta: Metrics): StudioDraft {
  if (template.scenario.nodes.find(n => n.id === nodeId)?.choices.some(c => c.id === choiceId)) throw new Error('TEMPLATE_ANCHOR');
  const next = clone(draft), choice = next.scenario.nodes.find(n => n.id === nodeId)?.choices.find(c => c.id === choiceId);
  if (!choice || (choice.later?.length ?? 0) >= 8 || !delayedTargets(next.scenario, choice.next).includes(at)) throw new Error('INVALID_STUDIO_EDIT');
  choice.later = [...(choice.later ?? []), {at, delta: {...delta}}];
  return next;
}
export function removeDelayed(draft: StudioDraft, template: ApprovedScenarioTemplate, nodeId: string, choiceId: string, index: number): StudioDraft {
  if (template.scenario.nodes.find(n => n.id === nodeId)?.choices.some(c => c.id === choiceId)) throw new Error('TEMPLATE_ANCHOR');
  const next = clone(draft), choice = next.scenario.nodes.find(n => n.id === nodeId)?.choices.find(c => c.id === choiceId);
  if (!choice?.later?.[index]) throw new Error('INVALID_STUDIO_EDIT');
  choice.later = choice.later.filter((_, i) => i !== index);
  return next;
}

/** Local preview through the canonical engine; never saved, never evidence. */
export function preview(draft: StudioDraft, choices: readonly string[]) {
  const s = draft.scenario; validateScenario(s);
  let state = replay(s, []);
  const commands = [];
  for (const [i, choice] of choices.entries()) {
    commands.push({requestId: 'preview' + i, node: state.node, choice, reason: 'Vista previa del editor', confidence: 50, assistance: 'guided' as const});
    state = replay(s, commands);
  }
  const node = s.nodes.find(n => n.id === state.node)!;
  return {node: node.id, title: node.title, finished: state.finished, metrics: state.metrics, options: node.choices.map(c => ({id: c.id, label: c.label})),
    path: state.events.map(e => ({node: e.node, choice: e.choice, before: e.before, after: e.after, delayed: e.triggered.length}))};
}

/** The exact command the existing management API accepts for `scenario/save`. */
export function saveCommand(draft: StudioDraft, scope: {organizationId: string; teamId?: string}, expectedRevision: number, requestId: string): ManagementCommand {
  return {kind: 'scenario', action: 'save', organizationId: scope.organizationId, resourceId: draft.id, version: draft.version, expectedRevision, requestId,
    ...(scope.teamId ? {teamId: scope.teamId} : {}),
    payload: {templateId: draft.templateId, templateVersion: draft.templateVersion, scenario: draft.scenario, actors: draft.actors,
      constraints: draft.constraints, rubrics: draft.rubrics, bindings: draft.bindings, sourceDeclaration: 'synthetic'}} as ManagementCommand;
}
export function workflowCommand(draft: StudioDraft, scope: {organizationId: string; teamId?: string}, action: 'validate' | 'submit_review', expectedRevision: number, requestId: string): ManagementCommand {
  return {kind: 'scenario', action, organizationId: scope.organizationId, resourceId: draft.id, version: draft.version, expectedRevision, requestId,
    ...(scope.teamId ? {teamId: scope.teamId} : {})} as ManagementCommand;
}
export function studioEnabled(env: Record<string, string | undefined> = process.env) {
  return env.CODEZERO_EVOLUTION_STUDIO === '1';
}

/** Garciloga Evolution F5 · organization templates (migration 20261103140000). */
export function orgTemplatesEnabled(env: Record<string, string | undefined> = process.env) {
  return env.CODEZERO_EVOLUTION_ORG_TEMPLATES === '1';
}
export type TemplateRow = {template_id: string; version: number; organization_id: string; scenario: Scenario; active: boolean};
/** Rows (already RLS-filtered) → approved templates for one organization, plus the global ones. Invalid rows are dropped. */
export function templatesFor(organizationId: string, global: readonly ApprovedScenarioTemplate[], rows: readonly TemplateRow[]): ApprovedScenarioTemplate[] {
  const own = rows.filter(r => r.active && r.organization_id === organizationId).flatMap(r => {
    try { validateScenario(r.scenario); } catch { return []; }
    return [{id: r.template_id, version: r.version, status: 'approved' as const, scope: {kind: 'organization' as const, organizationId}, scenario: clone(r.scenario)}];
  });
  return [...global, ...own];
}
