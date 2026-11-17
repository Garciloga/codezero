/**
 * Mapa único y debrief. Todo se calcula a partir del escenario y de la simulación
 * (semilla + acciones), sin estado oculto adicional.
 */
import {COMPETENCIES, type CompetencyKey} from '../competency-matrix.ts';
import {act, availableOptions, choose, nodeOf, situationOf, startGame, type Action} from './engine.ts';
import {INDICATORS} from './types.ts';
import type {Carry, GameConfig, GameState, IndicatorKey, Scenario} from './types.ts';

// ── Mapa ───────────────────────────────────────────────────────────────────
export type MapNode = {id: string; x: number; y: number; kind: string; status: 'visited'|'current'|'unvisited'};
export type MapEdge = {from: string; to: string; option: string; status: 'taken'|'notTaken'|'unreached'; conditional: boolean};
export type MapDeferred = {from: string; to: string; option: string; fired: boolean; defused: boolean};
export type DecisionMap = {nodes: MapNode[]; edges: MapEdge[]; deferred: MapDeferred[]; width: number; height: number};

/** Capas por camino más largo desde el inicio: el layout sale de los datos, sin coordenadas a mano. */
export function layoutLayers(s: Scenario): Map<string, number> {
  const depth = new Map<string, number>([[s.start, 0]]);
  const order: string[] = [];
  const seen = new Set<string>();
  const topo = (id: string) => {
    if (seen.has(id)) return; seen.add(id);
    for (const o of nodeOf(s, id).options) for (const t of [o.next, ...(o.nextWhen ?? []).map(r => r.next)]) topo(t);
    order.unshift(id);
  };
  topo(s.start);
  for (const id of order) for (const o of nodeOf(s, id).options) for (const t of [o.next, ...(o.nextWhen ?? []).map(r => r.next)])
    depth.set(t, Math.max(depth.get(t) ?? 0, (depth.get(id) ?? 0) + 1));
  return depth;
}

export function decisionMap(s: Scenario, st: GameState): DecisionMap {
  const layers = layoutLayers(s);
  const byLayer = new Map<number, string[]>();
  for (const n of s.nodes) { const d = layers.get(n.id) ?? 0; byLayer.set(d, [...(byLayer.get(d) ?? []), n.id]); }
  const visited = new Set(st.history.flatMap(h => [h.node, ...(h.to ? [h.to] : [])]).concat(s.start));
  const pos = new Map<string, {x: number; y: number}>();
  let height = 0;
  for (const [d, ids] of byLayer) { ids.forEach((id, i) => pos.set(id, {x: d, y: i})); height = Math.max(height, ids.length); }
  const taken = new Set(st.history.filter(h => h.option).map(h => `${h.node}|${h.option}|${h.to}`));
  const nodes = s.nodes.map(n => ({id: n.id, kind: n.kind, ...pos.get(n.id)!,
    status: (n.id === st.node ? 'current' : visited.has(n.id) ? 'visited' : 'unvisited') as MapNode['status']}));
  const edges: MapEdge[] = s.nodes.flatMap(n => n.options.flatMap(o => [
    {to: o.next, conditional: false}, ...(o.nextWhen ?? []).map(r => ({to: r.next, conditional: true})),
  ].map(({to, conditional}) => ({from: n.id, to, option: o.id, conditional,
    status: (taken.has(`${n.id}|${o.id}|${to}`) ? 'taken' : visited.has(n.id) ? 'notTaken' : 'unreached') as MapEdge['status']}))));
  const deferred: MapDeferred[] = [
    ...st.history.flatMap(h => h.triggered.map(t => ({from: t.fromNode, to: h.to ?? h.node, option: t.option, fired: !t.defused, defused: t.defused}))),
    ...st.pending.filter(p => p.atNode).map(p => ({from: p.fromNode, to: p.atNode!, option: p.option, fired: false, defused: false})),
  ];
  return {nodes, edges, deferred, width: byLayer.size, height};
}

// ── Punto de no retorno ────────────────────────────────────────────────────
/** Cierres alcanzables desde un estado (sin eventos aleatorios futuros). `null` si excede el presupuesto. */
export function reachableCloses(s: Scenario, st: GameState, budget = 20000): Set<string> | null {
  const out = new Set<string>();
  let left = budget;
  const walk = (x: GameState): boolean => {
    if (--left < 0) return false;
    if (x.finished) { out.add(x.close!); return true; }
    for (const o of availableOptions(s, x)) if (!walk(choose(s, x, o.id, {events: false}))) return false;
    return true;
  };
  return walk(st) ? out : null;
}

export function actionsOf(st: GameState): Action[] {
  return st.history.flatMap((h): Action[] => h.kind === 'situation' ? [h.timedOut ? {type: 'timeout'} : {type: 'choose', option: h.option!}]
    : h.kind === 'choice' ? [{type: 'choose', option: h.option!}]
    : h.kind === 'timeout' ? [{type: 'timeout'}] : h.kind === 'investigate' ? [{type: 'investigate', variable: h.reveal!}] : []);
}

export type NoReturn = {node: string; seq: number; option: string | null} | null;
/** Primer momento a partir del cual el cierre final quedó definido. */
export function pointOfNoReturn(s: Scenario, final: GameState, carry?: Carry): NoReturn {
  if (!final.finished) return null;
  let st = startGame(s, final.config, carry);
  const check = (x: GameState) => { const r = reachableCloses(s, x); return !!r && r.size === 1 && r.has(final.close!); };
  if (check(st)) return {node: s.start, seq: 0, option: null};
  for (const a of actionsOf(final)) {
    const node = st.node;
    st = act(s, st, a);
    const last = [...st.history].reverse().find(h => h.kind !== 'event')!;
    if (a.type !== 'investigate' && check(st)) return {node, seq: last.seq, option: last.option ?? null};
  }
  return null;
}

// ── Debrief ────────────────────────────────────────────────────────────────
export type Debrief = {
  close: string;
  noReturn: NoReturn;
  series: Record<IndicatorKey, number[]>;
  competencies: {key: CompetencyKey; label: string; count: number}[];
  timeouts: number; investigations: number; events: string[];
  deferredFired: number; deferredDefused: number;
  /** Práctica: nunca es evidencia canónica (lib/evolution/evidence-classes.ts). */
  evidenceClass: 'simulation';
};

export function debrief(s: Scenario, st: GameState, carry?: Carry): Debrief {
  if (!st.finished) throw new Error('GAME_NOT_FINISHED');
  const series = Object.fromEntries(INDICATORS.map(k => [k, [st.history[0]?.before[k] ?? st.indicators[k], ...st.history.map(h => h.after[k])]])) as Record<IndicatorKey, number[]>;
  const counts = new Map<CompetencyKey, number>();
  for (const h of st.history) if (h.option) {
    const o = h.kind === 'situation' ? situationOf(st)!.options.find(x => x.id === h.option)! : nodeOf(s, h.node).options.find(x => x.id === h.option)!;
    for (const c of o.competencies) counts.set(c, (counts.get(c) ?? 0) + 1);
  }
  const trig = st.history.flatMap(h => h.triggered);
  return {close: st.close!, noReturn: pointOfNoReturn(s, st, carry), series,
    competencies: [...counts].map(([key, count]) => ({key, label: COMPETENCIES[key], count})).sort((a, b) => b.count - a.count || a.key.localeCompare(b.key)),
    timeouts: st.history.filter(h => h.kind === 'timeout').length, investigations: st.history.filter(h => h.kind === 'investigate').length,
    events: st.history.filter(h => h.kind === 'event').map(h => h.event!),
    deferredFired: trig.filter(t => !t.defused).length, deferredDefused: trig.filter(t => t.defused).length, evidenceClass: 'simulation'};
}

export function defaultConfig(seed: number): GameConfig { return {seed, archetype: 'analitico', industry: 'saas', difficulty: 'senior'}; }
