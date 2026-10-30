/**
 * Compiles an authored chapter + participant context into an immutable engine
 * Scenario, and folds a finished engine State back into the persistent world.
 * Uses only the public Frente 1 engine API (validateScenario/replay types).
 */
import {validateScenario,type Choice,type Scenario,type Scene,type State} from '../../detroid/engine.ts';
import type {AuthoredChapter,AuthoredChoice,Carry,Condition,Locale,LocalizedText,ParticipantContext,WorldState} from './types.ts';

export const EMPTY_WORLD: WorldState = Object.freeze({flags:[],relations:{},orgs:{},hooks:[],lessons:[],completed:[]});

export function text(value: LocalizedText, locale: Locale = 'es-MX'): string {
  return value[locale] ?? value['es-MX'];
}

export function matches(cond: Condition|undefined, ctx: ParticipantContext): boolean {
  if (!cond) return true;
  const w = ctx.world;
  if (cond.roles && !cond.roles.includes(ctx.role)) return false;
  if (cond.experience && !cond.experience.includes(ctx.experience)) return false;
  if (cond.flag && !w.flags.includes(cond.flag)) return false;
  if (cond.notFlag && w.flags.includes(cond.notFlag)) return false;
  if (cond.hook && !w.hooks.some(h => h.id === cond.hook)) return false;
  if (cond.relationAtLeast && (w.relations[cond.relationAtLeast.who] ?? 0) < cond.relationAtLeast.value) return false;
  if (cond.relationBelow && (w.relations[cond.relationBelow.who] ?? 0) >= cond.relationBelow.value) return false;
  if (cond.all && !cond.all.every(c => matches(c, ctx))) return false;
  if (cond.any && !cond.any.some(c => matches(c, ctx))) return false;
  return true;
}

/** FNV-1a, stable across runtimes; identifies the compiled variant. */
export function contentHash(value: unknown): string {
  const json = JSON.stringify(value);
  let h = 0x811c9dc5;
  for (let i = 0; i < json.length; i++) { h ^= json.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, '0');
}

export type CompiledChapter = Readonly<{
  chapterKey: string;
  scenario: Scenario;
  variant: string;
  activeNodes: readonly string[];
  /** Authored choice lookup for carry folding (by node:choice). */
  choices: ReadonlyMap<string, AuthoredChoice>;
}>;

/**
 * `strings` is an optional translation overlay for this chapter (see translations/).
 * Text never affects the variant id, so the same attempt replays in any locale.
 */
export function compileChapter(ch: AuthoredChapter, ctx: ParticipantContext, locale: Locale = 'es-MX', strings?: Readonly<Record<string, string>>): CompiledChapter {
  const tr = (key: string, value: LocalizedText) => (locale !== 'es-MX' && strings?.[key]) || text(value, locale);
  const active = ch.nodes.filter(n => matches(n.when, ctx));
  const activeIds = new Set(active.map(n => n.id));
  const choices = new Map<string, AuthoredChoice>();
  const nodes: Scene[] = active.map(n => {
    const scene: Scene = {id: n.id, title: tr('n.' + n.id, n.title), choices: []};
    if (n.terminal) scene.terminal = true;
    for (const c of n.choices) {
      if (!matches(c.when, ctx)) continue;
      const next = c.nextWhen?.find(r => matches(r.when, ctx) && activeIds.has(r.next))?.next ?? c.next;
      if (!activeIds.has(next)) throw new Error('INACTIVE_TARGET:' + ch.key + ':' + n.id + ':' + c.id + '->' + next);
      const choice: Choice = {id: c.id, label: tr('c.' + n.id + '.' + c.id, c.label), next, delta: {...c.delta}};
      const later = (c.later ?? []).filter(e => activeIds.has(e.at)).map(e => ({at: e.at, delta: {...e.delta}}));
      if (later.length) choice.later = later;
      if (c.minimumMetrics) choice.minimumMetrics = {...c.minimumMetrics};
      scene.choices.push(choice);
      choices.set(n.id + ':' + c.id, c);
    }
    return scene;
  });
  const initial = {...ch.initial};
  for (const rule of ch.initialWhen ?? []) if (matches(rule.when, ctx)) for (const [k, v] of Object.entries(rule.delta)) initial[k] = (initial[k] ?? 0) + v;
  const start = ch.startByRole?.[ctx.role] ?? ch.start;
  const prune = pruneUnreachable(start, nodes);
  const body = {start, initial, nodes: prune};
  // Structure only (ids, transitions, numbers): titles and labels are excluded.
  const variant = contentHash({start, initial, nodes: prune.map(n => ({id: n.id, terminal: !!n.terminal, choices: n.choices.map(c => ({id: c.id, next: c.next, delta: c.delta, later: c.later ?? null, min: c.minimumMetrics ?? null}))}))});
  const scenario: Scenario = {id: (ch.key + '-' + variant).slice(0, 100), version: ch.contentVersion, ...body};
  validateScenario(scenario);
  return Object.freeze({chapterKey: ch.key, scenario, variant, activeNodes: prune.map(n => n.id), choices});
}

function pruneUnreachable(start: string, nodes: Scene[]): Scene[] {
  const byId = new Map(nodes.map(n => [n.id, n])), seen = new Set<string>(), stack = [start];
  while (stack.length) { const id = stack.pop()!; if (seen.has(id) || !byId.has(id)) continue; seen.add(id); for (const c of byId.get(id)!.choices) stack.push(c.next); }
  const kept = nodes.filter(n => seen.has(n.id));
  for (const n of kept) for (const c of n.choices) if (c.later) { c.later = c.later.filter(e => seen.has(e.at)); if (!c.later.length) delete c.later; }
  return kept;
}

function applyCarry(world: WorldState, carry: Carry|undefined, chapter: string, choice: string): WorldState {
  if (!carry) return world;
  const flags = new Set(world.flags);
  for (const f of carry.clearFlags ?? []) flags.delete(f);
  for (const f of carry.flags ?? []) flags.add(f);
  const relations = {...world.relations};
  for (const [k, v] of Object.entries(carry.relations ?? {})) relations[k] = (relations[k] ?? 0) + v;
  const orgs: Record<string, Record<string, number>> = {};
  for (const [k, v] of Object.entries(world.orgs)) orgs[k] = {...v};
  for (const [org, delta] of Object.entries(carry.orgs ?? {})) { orgs[org] ??= {}; for (const [k, v] of Object.entries(delta)) orgs[org][k] = (orgs[org][k] ?? 0) + v; }
  const hooks = world.hooks.filter(h => !(carry.resolveHooks ?? []).includes(h.id)); for (const h of carry.hooks ?? []) if (!hooks.some(x => x.id === h.id)) hooks.push(h);
  const lessons = carry.lesson ? [...world.lessons, {chapter, choice, text: carry.lesson}] : world.lessons;
  return {...world, flags: [...flags].sort(), relations, orgs, hooks, lessons};
}

/** Pure fold from a finished, replayed engine State. Never accepts client-supplied world data. */
export function foldWorld(ch: AuthoredChapter, compiled: CompiledChapter, state: State, world: WorldState): WorldState {
  if (!state.finished) throw new Error('CHAPTER_NOT_FINISHED');
  if (state.scenario !== compiled.scenario.id || state.version !== compiled.scenario.version) throw new Error('STATE_SCENARIO_MISMATCH');
  if (world.completed.includes(ch.key)) throw new Error('CHAPTER_ALREADY_FOLDED');
  let next = world;
  for (const e of state.events) next = applyCarry(next, compiled.choices.get(e.node + ':' + e.choice)?.carry, ch.key, e.choice);
  for (const rule of ch.outcomes ?? []) {
    const v = state.metrics[rule.metric];
    if ((rule.atLeast === undefined || v >= rule.atLeast) && (rule.below === undefined || v < rule.below)) next = applyCarry(next, rule.carry, ch.key, 'outcome:' + rule.metric);
  }
  return {...next, completed: [...next.completed, ch.key]};
}
