import {createHash} from 'node:crypto';
import type {Command} from './engine.ts';

/** Prisma Evolution F1: multi-chapter causal campaign engine.
 * Pure and deterministic. State is ALWAYS derived by replaying trusted commands
 * against an immutable, versioned campaign definition; clients never send state.
 * Dimension keys are namespaced: resources.*, risks.*, relationships.*.
 * Boolean facts (commitments, narrative flags) live in `flags`.
 */
export type Metrics = Record<string, number>;
export type Condition =
  | {all: Condition[]} | {any: Condition[]} | {not: Condition}
  | {flag: string} | {metric: string; gte?: number; lte?: number}
  | {decided: {node: string; choice: string}};
export type EffectKind = 'immediate' | 'deferred' | 'cumulative' | 'conditional' | 'cross';
export type EffectRule = {
  id: string; kind: EffectKind;
  delta?: Metrics; set?: Record<string, boolean>;
  /** deferred/cross: fires when the campaign enters this chapter (or later). */
  atChapter?: string;
  /** conditional/cross: evaluated when the effect resolves, not when scheduled. */
  when?: Condition;
  /** cumulative: adds `amount` to accumulator; applies delta/set once threshold reached. */
  accumulator?: string; amount?: number; threshold?: number;
  /** Reversible pending effects are cancelled if this flag is set before they fire. */
  cancelledBy?: string; irreversible?: boolean;
};
export type CampaignEvent = {id: string; title: string; when: Condition; effects: EffectRule[]};
export type CampaignChoice = {
  id: string; label: string; next: string; requires?: Condition;
  difficulty?: {base: number; modifiers?: {when: Condition; delta: number; note: string}[]};
  effects?: EffectRule[];
};
export type CampaignNode = {
  id: string; title: string; terminal?: boolean;
  /** Professional dilemma: explicit trade-offs, no universally correct answer. */
  dilemma?: {tradeoffs: string[]};
  context?: {when: Condition; text: string}[];
  onEnter?: CampaignEvent[];
  choices: CampaignChoice[];
};
export type Chapter = {id: string; title: string; month: number; start: string; nodes: CampaignNode[]};
export type CampaignDefinition = {
  id: string; version: number;
  initial: Metrics; flags: string[]; accumulators?: string[];
  chapters: Chapter[];
};
export type Cause = {sequence: number; chapter: string; node: string; choice: string};
export type LedgerEntry = {
  index: number; effect: string; kind: EffectKind | 'event';
  status: 'applied' | 'cancelled' | 'condition_false' | 'accumulated';
  cause: Cause | null; event?: string;
  observed: {sequence: number; chapter: string; node: string; month: number};
  delta: Metrics; set: Record<string, boolean>; irreversible: boolean;
};
type Pending = EffectRule & {cause: Cause; key: string};
export type DecisionRecord = Command & {sequence: number; chapter: string; month: number; difficulty: number};
export type CampaignState = {
  campaign: string; version: number; chapter: string; month: number; node: string;
  metrics: Metrics; flags: Record<string, boolean>; accumulators: Record<string, number>;
  decisions: DecisionRecord[]; pending: Pending[]; ledger: LedgerEntry[]; finished: boolean;
};

function fail(code: string): never { throw new Error(code); }
const ID = /^[a-zA-Z0-9_-]{1,100}$/;
const KEY = /^(resources|risks|relationships)\.[a-zA-Z0-9_-]{1,60}$/;
const FORBIDDEN = new Set(['__proto__', 'constructor', 'prototype']);

type Index = {nodes: Map<string, CampaignNode>; chapterOf: Map<string, Chapter>; order: Map<string, number>};
function index(def: CampaignDefinition): Index {
  const nodes = new Map<string, CampaignNode>(), chapterOf = new Map<string, Chapter>(), order = new Map<string, number>();
  def.chapters.forEach((c, i) => { order.set(c.id, i); for (const n of c.nodes) { if (nodes.has(n.id)) fail('DUPLICATE_NODE'); nodes.set(n.id, n); chapterOf.set(n.id, c); } });
  return {nodes, chapterOf, order};
}

export function evaluate(cond: Condition | undefined, s: Pick<CampaignState, 'metrics' | 'flags' | 'decisions'>): boolean {
  if (!cond) return true;
  if ('all' in cond) return cond.all.every(c => evaluate(c, s));
  if ('any' in cond) return cond.any.some(c => evaluate(c, s));
  if ('not' in cond) return !evaluate(cond.not, s);
  if ('flag' in cond) return s.flags[cond.flag] === true;
  if ('metric' in cond) { const v = s.metrics[cond.metric]; return Number.isFinite(v) && (cond.gte === undefined || v >= cond.gte) && (cond.lte === undefined || v <= cond.lte); }
  return s.decisions.some(d => d.node === cond.decided.node && d.choice === cond.decided.choice);
}

export function difficultyOf(choice: CampaignChoice, s: Pick<CampaignState, 'metrics' | 'flags' | 'decisions'>): number {
  const d = choice.difficulty; if (!d) return 0;
  return Math.max(0, Math.min(100, (d.modifiers ?? []).reduce((v, m) => v + (evaluate(m.when, s) ? m.delta : 0), d.base)));
}

/* ------------------------------ Validation ------------------------------ */
export type ValidationIssue = {code: string; at: string};
function conditionRefs(cond: Condition | undefined, out: {flags: string[]; metrics: string[]; decided: {node: string; choice: string}[]; contradictions: number}) {
  if (!cond) return;
  if ('all' in cond) {
    cond.all.forEach(c => conditionRefs(c, out));
    const pos = cond.all.flatMap(c => 'flag' in c ? [c.flag] : []);
    const neg = cond.all.flatMap(c => 'not' in c && 'flag' in c.not ? [c.not.flag] : []);
    if (pos.some(f => neg.includes(f))) out.contradictions++;
    const ranges = new Map<string, {lo: number; hi: number}>();
    for (const c of cond.all) if ('metric' in c) {
      const r = ranges.get(c.metric) ?? {lo: -Infinity, hi: Infinity};
      if (c.gte !== undefined) r.lo = Math.max(r.lo, c.gte); if (c.lte !== undefined) r.hi = Math.min(r.hi, c.lte);
      ranges.set(c.metric, r); if (r.lo > r.hi) out.contradictions++;
    }
  } else if ('any' in cond) cond.any.forEach(c => conditionRefs(c, out));
  else if ('not' in cond) conditionRefs(cond.not, out);
  else if ('flag' in cond) out.flags.push(cond.flag);
  else if ('metric' in cond) { out.metrics.push(cond.metric); if (cond.gte !== undefined && cond.lte !== undefined && cond.gte > cond.lte) out.contradictions++; }
  else out.decided.push(cond.decided);
}

/** Static + exhaustive validation. Returns every issue instead of failing fast so
 * authors get a complete report; `assertValidCampaign` fails closed. */
export function validateCampaign(def: CampaignDefinition, opts: {maxPaths?: number} = {}): ValidationIssue[] {
  const issues: ValidationIssue[] = [], push = (code: string, at: string) => issues.push({code, at});
  if (!def || !ID.test(def.id) || !Number.isSafeInteger(def.version) || def.version < 1 || !Array.isArray(def.chapters) || !def.chapters.length) return [{code: 'INVALID_CAMPAIGN', at: String(def?.id)}];
  let ix: Index; try { ix = index(def); } catch (e) { return [{code: (e as Error).message, at: def.id}]; }
  const flags = new Set(def.flags), accs = new Set(def.accumulators ?? []), metricKeys = new Set(Object.keys(def.initial));
  for (const [k, v] of Object.entries(def.initial)) if (!KEY.test(k) || FORBIDDEN.has(k) || !Number.isFinite(v)) push('INVALID_METRIC', k);
  for (const f of def.flags) if (!ID.test(f)) push('INVALID_FLAG', f);
  const months = def.chapters.map(c => c.month);
  if (months.some((m, i) => !Number.isSafeInteger(m) || m < 1 || (i > 0 && m <= months[i - 1]))) push('NON_MONOTONIC_TIMELINE', def.id);
  // Graph: edges node -> next. Ancestors used for impossible `decided` dependencies.
  const edges = new Map<string, string[]>();
  for (const ch of def.chapters) {
    if (!ix.nodes.has(ch.start) || ix.chapterOf.get(ch.start) !== ch) push('INVALID_CHAPTER_START', ch.id);
    for (const n of ch.nodes) {
      if (!ID.test(n.id) || !n.title?.trim()) push('INVALID_NODE', n.id);
      if (n.terminal ? n.choices.length : !n.choices.length) push('INVALID_TERMINAL', n.id);
      if (new Set(n.choices.map(c => c.id)).size !== n.choices.length) push('DUPLICATE_CHOICE', n.id);
      if (n.dilemma && n.dilemma.tradeoffs.length < 2) push('DILEMMA_WITHOUT_TRADEOFFS', n.id);
      edges.set(n.id, n.choices.map(c => c.next));
      for (const c of n.choices) {
        const target = ix.nodes.get(c.next);
        if (!ID.test(c.id) || !c.label?.trim() || !target) { push('INVALID_CHOICE', `${n.id}.${c.id}`); continue; }
        // Time only moves forward: a choice may stay in-chapter or advance to the NEXT chapter's start.
        const from = ix.order.get(ch.id)!, to = ix.order.get(ix.chapterOf.get(c.next)!.id)!;
        if (to < from || to > from + 1 || (to === from + 1 && def.chapters[to].start !== c.next)) push('INVALID_CHAPTER_TRANSITION', `${n.id}.${c.id}`);
      }
    }
  }
  const checkCond = (cond: Condition | undefined, at: string, owner?: string) => {
    const r = {flags: [] as string[], metrics: [] as string[], decided: [] as {node: string; choice: string}[], contradictions: 0};
    conditionRefs(cond, r);
    r.flags.filter(f => !flags.has(f)).forEach(f => push('UNKNOWN_FLAG', `${at}:${f}`));
    r.metrics.filter(m => !metricKeys.has(m)).forEach(m => push('UNKNOWN_METRIC', `${at}:${m}`));
    if (r.contradictions) push('CONTRADICTORY_CONDITION', at);
    for (const d of r.decided) {
      const n = ix.nodes.get(d.node);
      if (!n || !n.choices.some(c => c.id === d.choice)) push('UNKNOWN_DECISION_REF', `${at}:${d.node}.${d.choice}`);
      else if (owner && !ancestors(owner).has(d.node)) push('IMPOSSIBLE_DEPENDENCY', `${at}:${d.node}`);
    }
  };
  const anc = new Map<string, Set<string>>();
  function ancestors(target: string): Set<string> {
    if (anc.has(target)) return anc.get(target)!;
    const out = new Set<string>(), stack = [target];
    while (stack.length) { const t = stack.pop()!; for (const [k, v] of edges) if (v.includes(t) && !out.has(k)) { out.add(k); stack.push(k); } }
    anc.set(target, out); return out;
  }
  const setters = new Set<string>();
  const checkEffect = (e: EffectRule, at: string, chapterIdx: number) => {
    if (!ID.test(e.id)) push('INVALID_EFFECT', at);
    for (const [k, v] of Object.entries(e.delta ?? {})) if (!metricKeys.has(k) || !Number.isFinite(v)) push('UNKNOWN_METRIC', `${at}:${k}`);
    for (const f of Object.keys(e.set ?? {})) { if (!flags.has(f)) push('UNKNOWN_FLAG', `${at}:${f}`); else if (e.set![f]) setters.add(f); }
    checkCond(e.when, `${at}.when`);
    if (e.cancelledBy && !flags.has(e.cancelledBy)) push('UNKNOWN_FLAG', `${at}:${e.cancelledBy}`);
    if (e.irreversible && e.cancelledBy) push('IRREVERSIBLE_CANCELLABLE', at);
    if (e.kind === 'deferred' || e.kind === 'cross') {
      const t = e.atChapter === undefined ? undefined : ix.order.get(e.atChapter);
      if (t === undefined) push('UNKNOWN_CHAPTER', at);
      else if (t <= chapterIdx) push('DEFERRED_INTO_PAST', at);
      if (e.kind === 'cross' && !e.when) push('CROSS_WITHOUT_CONDITION', at);
    } else if (e.atChapter) push('UNEXPECTED_SCHEDULE', at);
    if (e.kind === 'conditional' && !e.when) push('CONDITIONAL_WITHOUT_CONDITION', at);
    if (e.kind === 'cumulative' && (!e.accumulator || !accs.has(e.accumulator) || !Number.isFinite(e.amount) || !Number.isFinite(e.threshold))) push('INVALID_ACCUMULATOR', at);
  };
  for (const ch of def.chapters) for (const n of ch.nodes) {
    const ci = ix.order.get(ch.id)!;
    for (const ev of n.onEnter ?? []) { checkCond(ev.when, `${n.id}!${ev.id}`, n.id); ev.effects.forEach(e => checkEffect(e, `${n.id}!${ev.id}.${e.id}`, ci)); }
    for (const ctx of n.context ?? []) checkCond(ctx.when, `${n.id}#context`, n.id);
    for (const c of n.choices) {
      checkCond(c.requires, `${n.id}.${c.id}.requires`, n.id);
      for (const m of c.difficulty?.modifiers ?? []) checkCond(m.when, `${n.id}.${c.id}.difficulty`, n.id);
      (c.effects ?? []).forEach(e => checkEffect(e, `${n.id}.${c.id}.${e.id}`, ci));
    }
  }
  for (const f of def.flags) {
    const used = JSON.stringify(def.chapters).includes(`"flag":"${f}"`) || JSON.stringify(def.chapters).includes(`"cancelledBy":"${f}"`);
    if (used && !setters.has(f)) push('FLAG_NEVER_SET', f);
  }
  // Cycles are never allowed: recovery is modelled as another node, not a loop.
  const visiting = new Set<string>(), visited = new Set<string>();
  const first = def.chapters[0].start;
  const visit = (k: string) => {
    if (visiting.has(k)) { push('CYCLE', k); return; } if (visited.has(k)) return;
    visiting.add(k); for (const nx of edges.get(k) ?? []) if (ix.nodes.has(nx)) visit(nx); visiting.delete(k); visited.add(k);
  };
  if (ix.nodes.has(first)) visit(first);
  for (const k of ix.nodes.keys()) if (!visited.has(k)) push('UNREACHABLE_NODE', k);
  if (issues.length) return issues;
  // Dynamic: exhaustively play every path; detect soft-locks, dead choices, never-reached terminals.
  const reachedChoice = new Set<string>(), max = opts.maxPaths ?? 20000; let paths = 0;
  const walk = (cmds: Command[]) => {
    if (++paths > max) { if (paths === max + 1) push('EXPLORATION_LIMIT', def.id); return; }
    const st = replayCampaign(def, cmds, {validated: true});
    if (st.finished) return;
    const avail = available(def, st);
    if (!avail.length) { push('SOFT_LOCK', st.node); return; }
    for (const c of avail) { reachedChoice.add(`${st.node}.${c.id}`); walk([...cmds, {requestId: `v${cmds.length}-${c.id}`, node: st.node, choice: c.id, reason: 'Validación exhaustiva de rutas.', confidence: 50, assistance: 'independent'}]); }
  };
  walk([]);
  for (const ch of def.chapters) for (const n of ch.nodes) for (const c of n.choices) if (paths <= max && !reachedChoice.has(`${n.id}.${c.id}`)) push('INACCESSIBLE_CHOICE', `${n.id}.${c.id}`);
  return issues;
}
export function assertValidCampaign(def: CampaignDefinition) {
  const issues = validateCampaign(def); if (issues.length) fail(`INVALID_CAMPAIGN:${issues.map(i => `${i.code}@${i.at}`).join(',')}`);
}

/* --------------------------------- Engine -------------------------------- */
function initialState(def: CampaignDefinition, ix: Index): CampaignState {
  const ch = def.chapters[0];
  const st: CampaignState = {campaign: def.id, version: def.version, chapter: ch.id, month: ch.month, node: ch.start,
    metrics: {...def.initial}, flags: Object.fromEntries(def.flags.map(f => [f, false])),
    accumulators: Object.fromEntries((def.accumulators ?? []).map(a => [a, 0])),
    decisions: [], pending: [], ledger: [], finished: false};
  enter(def, ix, st, 0);
  return st;
}
function applyRule(st: CampaignState, e: EffectRule, cause: Cause | null, sequence: number, event?: string) {
  const observed = {sequence, chapter: st.chapter, node: st.node, month: st.month};
  const entry = (status: LedgerEntry['status'], delta: Metrics = {}, set: Record<string, boolean> = {}) =>
    st.ledger.push({index: st.ledger.length + 1, effect: e.id, kind: event ? 'event' : e.kind, status, cause, ...(event ? {event} : {}), observed, delta, set, irreversible: !!e.irreversible});
  if (e.when && !evaluate(e.when, st)) return entry('condition_false');
  if (e.kind === 'cumulative') {
    const before = st.accumulators[e.accumulator!]; const after = before + e.amount!;
    st.accumulators[e.accumulator!] = after;
    if (!(before < e.threshold! && after >= e.threshold!)) return entry('accumulated');
  }
  const delta = {...(e.delta ?? {})}, set = {...(e.set ?? {})};
  for (const [k, v] of Object.entries(delta)) { const n = st.metrics[k] + v; if (!Number.isFinite(n)) fail('METRIC_OVERFLOW'); st.metrics[k] = n; }
  Object.assign(st.flags, set);
  entry('applied', delta, set);
}
/** Entering a node: resolve due pending effects (cancel reversible ones first), then node events. */
function enter(def: CampaignDefinition, ix: Index, st: CampaignState, sequence: number) {
  const ch = ix.chapterOf.get(st.node)!; const idx = ix.order.get(ch.id)!;
  st.chapter = ch.id; st.month = ch.month;
  const due = st.pending.filter(p => ix.order.get(p.atChapter!)! <= idx);
  st.pending = st.pending.filter(p => !due.includes(p));
  for (const p of due) {
    const {cause, key: _k, ...rule} = p;
    if (rule.cancelledBy && !rule.irreversible && st.flags[rule.cancelledBy]) {
      st.ledger.push({index: st.ledger.length + 1, effect: rule.id, kind: rule.kind, status: 'cancelled', cause, observed: {sequence, chapter: st.chapter, node: st.node, month: st.month}, delta: {}, set: {}, irreversible: false});
    } else applyRule(st, rule, cause, sequence);
  }
  for (const ev of ix.nodes.get(st.node)!.onEnter ?? []) {
    if (!evaluate(ev.when, st)) continue;
    // Attribute the event to the decisions whose flags/choices made it true: the latest decision that set a referenced flag.
    const cause = attribute(st, ev.when);
    for (const e of ev.effects) applyRule(st, e, cause, sequence, ev.id);
  }
  st.finished = !!ix.nodes.get(st.node)!.terminal;
}
function attribute(st: CampaignState, cond: Condition): Cause | null {
  const r = {flags: [] as string[], metrics: [] as string[], decided: [] as {node: string; choice: string}[], contradictions: 0};
  conditionRefs(cond, r);
  for (let i = st.ledger.length - 1; i >= 0; i--) {
    const l = st.ledger[i]; if (l.status === 'applied' && l.cause && r.flags.some(f => l.set[f] === true)) return l.cause;
  }
  const d = st.decisions.filter(x => r.decided.some(y => y.node === x.node && y.choice === x.choice)).at(-1);
  return d ? {sequence: d.sequence, chapter: d.chapter, node: d.node, choice: d.choice} : null;
}
export function available(def: CampaignDefinition, st: CampaignState): CampaignChoice[] {
  const node = index(def).nodes.get(st.node)!; return st.finished ? [] : node.choices.filter(c => evaluate(c.requires, st));
}
function validCommand(c: Command) {
  return c && ID.test(c.requestId) && typeof c.node === 'string' && typeof c.choice === 'string' && typeof c.reason === 'string' && c.reason.trim().length >= 10 && c.reason.length <= 4000
    && Number.isInteger(c.confidence) && c.confidence >= 0 && c.confidence <= 100 && ['independent', 'guided'].includes(c.assistance);
}
function step(def: CampaignDefinition, ix: Index, st: CampaignState, input: Command): CampaignState {
  if (!validCommand(input)) fail('INVALID_COMMAND');
  const prior = st.decisions.find(d => d.requestId === input.requestId);
  if (prior) {
    if ((['node', 'choice', 'reason', 'confidence', 'assistance'] as const).some(k => prior[k] !== input[k])) fail('IDEMPOTENCY_CONFLICT');
    return st;
  }
  if (st.finished || input.node !== st.node) fail('STALE_DECISION');
  const choice = ix.nodes.get(st.node)!.choices.find(c => c.id === input.choice);
  if (!choice || !evaluate(choice.requires, st)) fail('CHOICE_UNAVAILABLE');
  const next: CampaignState = structuredClone(st);
  const sequence = st.decisions.length + 1;
  const cause: Cause = {sequence, chapter: st.chapter, node: st.node, choice: choice.id};
  next.decisions.push({requestId: input.requestId, node: input.node, choice: input.choice, reason: input.reason, confidence: input.confidence, assistance: input.assistance, sequence, chapter: st.chapter, month: st.month, difficulty: difficultyOf(choice, st)});
  (choice.effects ?? []).forEach((e, i) => {
    if (e.kind === 'deferred' || e.kind === 'cross') next.pending.push({...structuredClone(e), cause, key: `${sequence}-${i}`});
    else applyRule(next, e, cause, sequence);
  });
  next.node = choice.next;
  enter(def, ix, next, sequence);
  return next;
}
/** Rebuild the full campaign state from commands only. Stored snapshots are never trusted. */
export function replayCampaign(def: CampaignDefinition, commands: Command[], opts: {validated?: boolean} = {}): CampaignState {
  if (!opts.validated) assertValidCampaign(def);
  if (!Array.isArray(commands) || commands.length > 5000) fail('TOO_MANY_COMMANDS');
  const ix = index(def);
  return commands.reduce((st, c) => step(def, ix, st, c), initialState(def, ix));
}
export function decideCampaign(def: CampaignDefinition, commands: Command[], command: Command, opts: {validated?: boolean} = {}): CampaignState {
  const ix = index(def);
  return step(def, ix, replayCampaign(def, commands, opts), command);
}
/** Stable digest of a derived state; stored alongside commands to detect tampering/drift. */
export function stateDigest(st: CampaignState): string {
  const canon = (v: unknown): unknown => Array.isArray(v) ? v.map(canon) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v as object).sort().map(k => [k, canon((v as Record<string, unknown>)[k])])) : v;
  return createHash('sha256').update(JSON.stringify(canon(st))).digest('hex');
}

/* ------------------------------ Projections ------------------------------ */
/** Learner-safe view: current situation only. No pending effects, no future nodes, no deltas of unchosen options. */
export function campaignView(def: CampaignDefinition, commands: Command[]) {
  const st = replayCampaign(def, commands), ix = index(def), node = ix.nodes.get(st.node)!;
  return {
    campaign: st.campaign, version: st.version, chapter: st.chapter, month: st.month, node: node.id, title: node.title,
    context: (node.context ?? []).filter(c => evaluate(c.when, st)).map(c => c.text),
    dilemma: node.dilemma ? {tradeoffs: [...node.dilemma.tradeoffs]} : null,
    finished: st.finished, metrics: {...st.metrics},
    commitments: Object.entries(st.flags).filter(([, v]) => v).map(([k]) => k).sort(),
    decisions: st.decisions.length,
    events: st.ledger.filter(l => l.kind === 'event' && l.status === 'applied' && l.observed.node === st.node).map(l => l.event!).filter((v, i, a) => a.indexOf(v) === i),
    choices: available(def, st).map(c => ({id: c.id, label: c.label, difficulty: difficultyOf(c, st)})),
  };
}
/** Auditable causal history: every resolved consequence with the decision that produced it. */
export function causalHistory(def: CampaignDefinition, commands: Command[]) {
  const st = replayCampaign(def, commands);
  return {campaign: st.campaign, version: st.version, basis: 'scenario_rule_replay' as const, digest: stateDigest(st),
    entries: st.ledger.map(l => ({...l, explanation: l.cause
      ? `${l.effect} (${l.kind}, ${l.status}) observado en ${l.observed.chapter}/${l.observed.node} mes ${l.observed.month}; causado por decisión #${l.cause.sequence} ${l.cause.node}.${l.cause.choice} en ${l.cause.chapter}.`
      : `${l.effect} (${l.kind}, ${l.status}) sin decisión causal atribuible.`}))};
}
/** Why does a given effect/event exist? Walks the ledger back to the originating decisions. */
export function explain(def: CampaignDefinition, commands: Command[], effectOrEvent: string) {
  return causalHistory(def, commands).entries.filter(e => e.effect === effectOrEvent || e.event === effectOrEvent);
}
