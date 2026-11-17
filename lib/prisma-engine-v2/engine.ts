/**
 * Prisma · motor v2. Puro y determinista: (escenario, estado, acción) → estado nuevo.
 * Toda la aleatoriedad sale de `state.rng` (mulberry32), así que la misma semilla y
 * las mismas acciones reproducen exactamente la misma simulación.
 */
import {ARCHETYPES, DIFFICULTIES, INDUSTRIES} from './catalog.ts';
import {SITUATION_AFTER_DECISION} from './industry-situations.ts';
import {INDICATORS, LOWER_IS_BETTER, WORLD_VARS} from './types.ts';
import type {
  Carry, Condition, Delta, GameConfig, GameState, IndicatorKey, Indicators, IndustrySituation, Locale, Option, Pending,
  Scenario, ScenarioNode, Step, Text, Triggered, WorldState, WorldVar,
} from './types.ts';

export class PrismaEngineError extends Error {}
function fail(code: string): never { throw new PrismaEngineError(code); }

// ── Aleatoriedad determinista ──────────────────────────────────────────────
/** mulberry32: devuelve [valor en [0,1), siguiente estado]. */
export function nextRandom(seed: number): [number, number] {
  const s = (seed + 0x6D2B79F5) >>> 0;
  let t = s;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return [((t ^ (t >>> 14)) >>> 0) / 4294967296, s];
}

export const text = (t: Text | undefined, locale: Locale) => (t ? (locale === 'en' && t.en ? t.en : t.es) : '');

// ── Helpers ────────────────────────────────────────────────────────────────
const clamp = (v: number) => Math.max(0, Math.min(100, Math.round(v)));
export const nodeOf = (s: Scenario, id: string): ScenarioNode => s.nodes.find(n => n.id === id) ?? fail('UNKNOWN_NODE');

/** Signo de bondad: +1 si el cambio ayuda, -1 si es un costo. */
export function goodness(key: IndicatorKey, value: number) {
  if (!value) return 0;
  return (LOWER_IS_BETTER.has(key) ? -value : value) > 0 ? 1 : -1;
}

export function evalCondition(c: Condition | undefined, st: Pick<GameState,'indicators'|'flags'|'chosen'|'world'|'config'>): boolean {
  if (!c) return true;
  for (const [k, v] of Object.entries(c.min ?? {})) if (st.indicators[k as IndicatorKey] < (v as number)) return false;
  for (const [k, v] of Object.entries(c.max ?? {})) if (st.indicators[k as IndicatorKey] > (v as number)) return false;
  if (c.flags && !c.flags.every(f => st.flags.includes(f))) return false;
  if (c.notFlags && c.notFlags.some(f => st.flags.includes(f))) return false;
  if (c.chose && !c.chose.every(o => st.chosen.includes(o))) return false;
  if (c.world && !Object.entries(c.world).every(([k, v]) => st.world[k as WorldVar] === v)) return false;
  if (c.archetype && !c.archetype.includes(st.config.archetype)) return false;
  if (c.industry && !c.industry.includes(st.config.industry)) return false;
  if (c.all && !c.all.every(x => evalCondition(x, st))) return false;
  if (c.any && !c.any.some(x => evalCondition(x, st))) return false;
  return true;
}

function scale(delta: Delta, st: GameState, withProfile = true): Delta {
  const diff = DIFFICULTIES[st.config.difficulty];
  const arch = ARCHETYPES[st.config.archetype];
  const ind = INDUSTRIES.find(i => i.key === st.config.industry)!;
  const out: Partial<Record<IndicatorKey, number>> = {};
  for (const [k, v] of Object.entries(delta) as [IndicatorKey, number][]) {
    const w = withProfile ? (arch.weights[k] ?? 1) * (ind.weights[k] ?? 1) : 1;
    const r = Math.round(v * w * diff.effectScale);
    if (r) out[k] = r;
  }
  return out;
}

function addDelta(ind: Indicators, d: Delta): Indicators {
  const out = {...ind};
  for (const [k, v] of Object.entries(d) as [IndicatorKey, number][]) out[k] = clamp(out[k] + v);
  return out;
}

const sumDeltas = (...ds: Delta[]): Delta => {
  const out: Partial<Record<IndicatorKey, number>> = {};
  for (const d of ds) for (const [k, v] of Object.entries(d) as [IndicatorKey, number][]) out[k] = (out[k] ?? 0) + v;
  return out;
};
const diffOf = (a: Indicators, b: Indicators): Delta =>
  Object.fromEntries(INDICATORS.filter(k => a[k] !== b[k]).map(k => [k, b[k] - a[k]]));

// ── Inicio ─────────────────────────────────────────────────────────────────
export function startGame(s: Scenario, config: GameConfig, carry?: Carry): GameState {
  if (!Number.isSafeInteger(config.seed)) fail('INVALID_SEED');
  if (!ARCHETYPES[config.archetype] || !DIFFICULTIES[config.difficulty] || !INDUSTRIES.some(i => i.key === config.industry)) fail('INVALID_CONFIG');
  let rng = config.seed >>> 0;
  const world = {} as WorldState;
  for (const v of WORLD_VARS) {
    const opts = s.world[v];
    const total = opts.reduce((a, o) => a + o.weight, 0);
    let r: number; [r, rng] = nextRandom(rng);
    let acc = 0, pick = opts[opts.length - 1].id;
    for (const o of opts) { acc += o.weight / total; if (r < acc) { pick = o.id; break; } }
    world[v] = pick;
  }
  // Situación de industria: solo si la configuración la pide (las simulaciones guardadas antes no la tienen).
  let situation: string | null = null;
  const pool = INDUSTRIES.find(i => i.key === config.industry)!.situations;
  if (config.situations === true && pool.length) {
    let r: number; [r, rng] = nextRandom(rng);
    situation = pool[Math.min(pool.length - 1, Math.floor(r * pool.length))].id;
  }
  // Encadenamiento: el estado final de otro escenario se mezcla con el inicial (promedio).
  const indicators = carry
    ? Object.fromEntries(INDICATORS.map(k => [k, clamp((s.initial[k] + carry.indicators[k]) / 2)])) as Indicators
    : {...s.initial};
  return {scenario: s.id, version: s.version, config, rng, node: s.start, indicators, world, revealed: [],
    flags: carry ? [...carry.flags] : [], chosen: [], decisions: 0, history: [], pending: [], firedEvents: [],
    situation, interrupt: false, situationDone: false, finished: false, close: null};
}

// ── Consultas ──────────────────────────────────────────────────────────────
/** Situación de industria activa (o sorteada) en esta simulación. */
export function situationOf(st: Pick<GameState, 'situation'|'config'>): IndustrySituation | null {
  if (!st.situation) return null;
  return INDUSTRIES.find(i => i.key === st.config.industry)?.situations.find(x => x.id === st.situation) ?? null;
}

export function availableOptions(s: Scenario, st: GameState): Option[] {
  if (st.finished) return [];
  if (st.interrupt) return situationOf(st)!.options.filter(o => evalCondition(o.requires, st)).map(o => ({...o, next: st.node}));
  return nodeOf(s, st.node).options.filter(o => evalCondition(o.requires, st));
}

/** Efecto inmediato real de una opción en este estado (variantes + perfil + dificultad). */
export function effectiveDelta(st: GameState, o: Option): Delta {
  const extra = (o.variants ?? []).filter(v => evalCondition(v.when, st)).map(v => v.effects);
  return scale(sumDeltas(o.effects, ...extra), st);
}

export function timeLimitFor(s: Scenario, st: GameState, nodeId = st.node): number | null {
  const base = st.interrupt && nodeId === st.node ? situationOf(st)!.timeLimit : nodeOf(s, nodeId).timeLimit;
  if (!base) return null;
  return Math.max(5, Math.round(base * DIFFICULTIES[st.config.difficulty].timeFactor * ARCHETYPES[st.config.archetype].timeFactor));
}

export function nodeBody(n: ScenarioNode, st: GameState, locale: Locale): string {
  const ind = INDUSTRIES.find(i => i.key === st.config.industry)!;
  const raw = text(n.bodyByArchetype?.[st.config.archetype] ?? n.body, locale);
  return raw.replaceAll('{cliente}', text(ind.client, locale));
}

// ── Transiciones ───────────────────────────────────────────────────────────
function firePending(s: Scenario, st: GameState, arrived: string, all: boolean): {state: GameState; triggered: Triggered[]} {
  const due = (p: Pending) => all || p.atNode === arrived || (p.dueDecision !== undefined && p.dueDecision <= st.decisions);
  let indicators = st.indicators;
  const triggered: Triggered[] = [];
  for (const p of st.pending.filter(due)) {
    const live = evalCondition(p.deferred.when, {...st, indicators});
    const applied = live ? scale(p.deferred.effects, st) : {};
    indicators = addDelta(indicators, applied);
    triggered.push({fromSeq: p.fromSeq, fromNode: p.fromNode, option: p.option, text: p.deferred.text, applied, defused: !live});
  }
  return {state: {...st, indicators, pending: st.pending.filter(p => !due(p))}, triggered};
}

function resolveClose(s: Scenario, st: GameState): string {
  const n = nodeOf(s, st.node);
  return (n.closes ?? []).find(r => evalCondition(r.when, st))?.close ?? fail('NO_CLOSE_MATCHED');
}

function rollEvent(s: Scenario, st: GameState): GameState {
  let rng = st.rng;
  for (const ev of s.events ?? []) {
    if (st.firedEvents.includes(ev.id) || !evalCondition(ev.when, st)) continue;
    let r: number; [r, rng] = nextRandom(rng);
    if (r >= ev.probability) continue;
    const applied = scale(ev.effects, st, false);
    const after = addDelta(st.indicators, applied);
    const step: Step = {seq: st.history.length + 1, kind: 'event', node: st.node, event: ev.id, before: st.indicators, after, applied, triggered: []};
    return {...st, rng, indicators: after, flags: [...new Set([...st.flags, ...(ev.setFlags ?? [])])],
      world: {...st.world, ...(ev.setWorld ?? {})}, firedEvents: [...st.firedEvents, ev.id], history: [...st.history, step]};
  }
  return {...st, rng};
}

export type ChooseOptions = Readonly<{events?: boolean}>;

function applyOption(s: Scenario, st: GameState, o: Option, kind: 'choice'|'timeout', opts: ChooseOptions): GameState {
  const before = st.indicators;
  const applied = effectiveDelta(st, o);
  const decisions = st.decisions + 1;
  const seq = st.history.length + 1;
  const flags = [...new Set([...st.flags.filter(f => !(o.clearFlags ?? []).includes(f)), ...(o.setFlags ?? [])])];
  const pending: Pending[] = [...st.pending, ...(o.deferred ?? []).map(d => ({fromSeq: seq, fromNode: st.node, option: o.id, deferred: d,
    ...(d.afterSteps !== undefined ? {dueDecision: decisions + d.afterSteps} : {}), ...(d.atNode ? {atNode: d.atNode} : {})}))];
  let next: GameState = {...st, indicators: addDelta(before, applied), flags, chosen: [...st.chosen, o.id], decisions, pending};
  const to = (o.nextWhen ?? []).find(r => evalCondition(r.when, next))?.next ?? o.next;
  next = {...next, node: to};
  const final = nodeOf(s, to).kind === 'final';
  const fired = firePending(s, next, to, final);
  next = fired.state;
  const step: Step = {seq, kind, node: st.node, option: o.id, to, before, after: next.indicators, applied, triggered: fired.triggered};
  next = {...next, history: [...next.history, step]};
  if (final) return {...next, finished: true, close: resolveClose(s, next)};
  next = opts.events === false ? next : rollEvent(s, next);
  return next.situation && !next.situationDone && next.decisions === SITUATION_AFTER_DECISION ? {...next, interrupt: true} : next;
}

/** Resuelve la situación de industria: aplica la opción y la simulación sigue en el mismo nodo. */
function applySituation(st: GameState, o: Option, timedOut: boolean): GameState {
  const before = st.indicators;
  const applied = effectiveDelta(st, o);
  const seq = st.history.length + 1;
  const flags = [...new Set([...st.flags.filter(f => !(o.clearFlags ?? []).includes(f)), ...(o.setFlags ?? [])])];
  const pending: Pending[] = [...st.pending, ...(o.deferred ?? []).map(d => ({fromSeq: seq, fromNode: st.node, option: o.id, deferred: d,
    ...(d.afterSteps !== undefined ? {dueDecision: st.decisions + d.afterSteps} : {})}))];
  const after = addDelta(before, applied);
  const step: Step = {seq, kind: 'situation', node: st.node, option: o.id, situation: st.situation!, timedOut, before, after, applied, triggered: []};
  return {...st, indicators: after, flags, chosen: [...st.chosen, o.id], pending, history: [...st.history, step], interrupt: false, situationDone: true};
}

export function choose(s: Scenario, st: GameState, optionId: string, opts: ChooseOptions = {}): GameState {
  if (st.finished) fail('GAME_FINISHED');
  const o = availableOptions(s, st).find(x => x.id === optionId) ?? fail('OPTION_NOT_AVAILABLE');
  if (st.interrupt) return applySituation(st, o, false);
  return applyOption(s, st, o, 'choice', opts);
}

/** El temporizador venció: se aplica la opción «no decidir» del nodo. */
export function timeout(s: Scenario, st: GameState, opts: ChooseOptions = {}): GameState {
  if (st.finished) fail('GAME_FINISHED');
  if (st.interrupt) return applySituation(st, availableOptions(s, st).find(x => x.inaction) ?? fail('NODE_NOT_TIMED'), true);
  const o = nodeOf(s, st.node).options.find(x => x.inaction) ?? fail('NODE_NOT_TIMED');
  return applyOption(s, st, o, 'timeout', opts);
}

/** Revela una variable oculta a cambio de tiempo (y lo que cueste en el escenario). */
export function investigate(s: Scenario, st: GameState, v: WorldVar): GameState {
  if (st.finished) fail('GAME_FINISHED');
  if (!WORLD_VARS.includes(v) || st.revealed.includes(v)) fail('INVALID_INVESTIGATION');
  const applied = scale(s.investigateCost, st, false);
  const after = addDelta(st.indicators, applied);
  const step: Step = {seq: st.history.length + 1, kind: 'investigate', node: st.node, reveal: v, before: st.indicators, after, applied, triggered: []};
  return {...st, indicators: after, revealed: [...st.revealed, v], history: [...st.history, step]};
}

export type Action = Readonly<{type: 'choose'; option: string} | {type: 'timeout'} | {type: 'investigate'; variable: WorldVar}>;
export function act(s: Scenario, st: GameState, a: Action): GameState {
  if (a.type === 'choose') return choose(s, st, a.option);
  if (a.type === 'timeout') return timeout(s, st);
  return investigate(s, st, a.variable);
}
/** Reconstruye una simulación a partir de semilla + acciones (no confía en estados guardados). */
export function replayGame(s: Scenario, config: GameConfig, actions: readonly Action[], carry?: Carry): GameState {
  return actions.reduce((st, a) => act(s, st, a), startGame(s, config, carry));
}

/** Estado que se entrega al siguiente escenario encadenado. */
export function exportCarry(s: Scenario, st: GameState): Carry {
  if (!st.finished || !st.close) fail('GAME_NOT_FINISHED');
  const keep = new Set(s.exportFlags ?? []);
  return {indicators: {...st.indicators}, flags: st.flags.filter(f => keep.has(f)).concat(`cierre:${s.id}:${st.close}`), from: s.id, close: st.close};
}

export {diffOf, sumDeltas};
