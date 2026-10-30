/**
 * Prisma Evolution · Frente 4 — participant causal graph projection.
 *
 * Projects a replayed season (F2 runtime over the F1 engine) into a graph of
 * decisions the participant has ALREADY made, plus causal edges that link a
 * decision to a later decision whose availability depended on it (flag or
 * future hook planted earlier). Everything is recomputed from replay; nothing
 * is read from the client.
 *
 * Spoiler policy: unvisited nodes, unsurfaced hooks, rules, deltas and metrics
 * never leave this module. Pending futures are reported only as a count per
 * month, without summaries.
 */
import {text} from './narrative/compiler.ts';
import type {ReplayedChapter} from './narrative/season-runtime.ts';
import type {AuthoredChapter,Condition,Locale} from './narrative/types.ts';

export const CHAPTERS_PER_MONTH = 3;

export type CausalNode = Readonly<{
  id: string;
  chapterKey: string;
  chapterTitle: string;
  /** 1-based chapter position inside the attempt (stage). */
  stage: number;
  /** Logical month (1–12) of the editorial catalog. */
  month: number;
  sequence: number;
  title: string;
  choice: string;
  kind: 'decision'|'event'|'recovery'|'close';
}>;

export type CausalEdge = Readonly<{
  from: string;
  to: string;
  kind: 'sequence'|'carry';
  /** True when cause and effect live in different chapters. */
  crossChapter: boolean;
}>;

export type CausalGraph = Readonly<{
  nodes: readonly CausalNode[];
  edges: readonly CausalEdge[];
  months: readonly Readonly<{month: number; stages: readonly number[]}>[];
  /** Futures planted but not yet surfaced; no summaries by design. */
  pendingByMonth: readonly Readonly<{month: number; count: number}>[];
}>;

const nodeId = (stage: number, sequence: number) => 's' + stage + 'e' + sequence;

function refs(cond: Condition|undefined, out: Set<string>): Set<string> {
  if (!cond) return out;
  if (cond.flag) out.add('flag:' + cond.flag);
  if (cond.hook) out.add('hook:' + cond.hook);
  for (const c of [...(cond.all ?? []), ...(cond.any ?? [])]) refs(c, out);
  return out;
}

function authoredConditions(ch: AuthoredChapter, node: string, choice: string): Set<string> {
  const out = new Set<string>();
  const n = ch.nodes.find(x => x.id === node);
  if (!n) return out;
  refs(n.when, out);
  const c = n.choices.find(x => x.id === choice);
  refs(c?.when, out);
  for (const r of c?.nextWhen ?? []) refs(r.when, out);
  return out;
}

export function projectCausalGraph(played: readonly ReplayedChapter[], locale: Locale = 'es-MX'): CausalGraph {
  const nodes: CausalNode[] = []; const edges: CausalEdge[] = [];
  /** Last decision that planted each flag/hook currently in the world. */
  const origin = new Map<string, string>();
  played.forEach((p, i) => {
    const stage = i + 1; const month = Math.floor(i / CHAPTERS_PER_MONTH) + 1;
    let previous: string|null = null;
    for (const e of p.state.events) {
      const id = nodeId(stage, e.sequence);
      const authored = p.chapter.nodes.find(n => n.id === e.node);
      const scene = p.compiled.scenario.nodes.find(n => n.id === e.node);
      nodes.push({
        id, chapterKey: p.chapter.key, chapterTitle: text(p.chapter.title, locale), stage, month, sequence: e.sequence,
        title: scene?.title ?? e.node,
        choice: scene?.choices.find(c => c.id === e.choice)?.label ?? e.choice,
        kind: authored?.kind ?? 'decision',
      });
      if (previous) edges.push({from: previous, to: id, kind: 'sequence', crossChapter: false});
      previous = id;
      for (const ref of authoredConditions(p.chapter, e.node, e.choice)) {
        const from = origin.get(ref);
        if (from && from !== id && !edges.some(x => x.from === from && x.to === id && x.kind === 'carry'))
          edges.push({from, to: id, kind: 'carry', crossChapter: !from.startsWith('s' + stage + 'e')});
      }
      const carry = p.compiled.choices.get(e.node + ':' + e.choice)?.carry;
      for (const f of carry?.flags ?? []) origin.set('flag:' + f, id);
      for (const h of carry?.hooks ?? []) origin.set('hook:' + h.id, id);
    }
  });
  const last = played.at(-1)?.worldAfter;
  const pending = new Map<number, number>();
  for (const h of last?.hooks ?? []) pending.set(h.month, (pending.get(h.month) ?? 0) + 1);
  const months = new Map<number, Set<number>>();
  for (const n of nodes) (months.get(n.month) ?? months.set(n.month, new Set()).get(n.month)!).add(n.stage);
  return {
    nodes, edges,
    months: [...months].sort((a, b) => a[0] - b[0]).map(([month, s]) => ({month, stages: [...s].sort((a, b) => a - b)})),
    pendingByMonth: [...pending].sort((a, b) => a[0] - b[0]).map(([month, count]) => ({month, count})),
  };
}

export type GraphWindow = Readonly<{fromStage: number; toStage: number; limit: number}>;

/**
 * Progressive loading: returns only the nodes in a stage window (bounded by
 * `limit`), the edges fully inside it, and boundary edges whose other end is
 * outside so the UI can draw an "off-screen cause" marker.
 */
export function graphWindow(graph: CausalGraph, w: GraphWindow) {
  const limit = Math.max(1, Math.min(500, Math.floor(w.limit)));
  const nodes = graph.nodes.filter(n => n.stage >= w.fromStage && n.stage <= w.toStage).slice(0, limit);
  const ids = new Set(nodes.map(n => n.id));
  return {
    nodes,
    edges: graph.edges.filter(e => ids.has(e.from) && ids.has(e.to)),
    boundary: graph.edges.filter(e => ids.has(e.from) !== ids.has(e.to)),
    truncated: graph.nodes.filter(n => n.stage >= w.fromStage && n.stage <= w.toStage).length > nodes.length,
  };
}
