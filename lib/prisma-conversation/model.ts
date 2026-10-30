import {replay, choiceEligible, validateScenario, type Command, type Metrics, type Scenario, type State} from '../detroid/engine.ts';
import type {CompetencyKey} from '../competency-matrix.ts';

/**
 * Garciloga Evolution · Frente 1 (Prisma conversacional).
 * A conversation is authored content that COMPILES to an ordinary Prisma Scenario and is
 * played only through the existing causal engine (replay/advance): same metrics, immediate
 * deltas, delayed `later` effects, DAG validation and idempotent commands. There is no second
 * engine. The client only holds the command list; the server replays it on every request.
 *
 * Practice only: results are class `simulation` (lib/evolution/evidence-classes.ts). They never
 * create canonical competency evidence, and nothing here calls an external AI service.
 */
export const CONVERSATION_CONTRACT_VERSION = 1 as const;
export type ConvLocale = 'es' | 'en' | 'pt' | 'fr';
export type Text = Record<ConvLocale, string>;
export type Role = 'client' | 'supervisor' | 'peer' | 'executive';
export type Character = {id: string; name: string; role: Role};
/** Narrative memory: a variant applies when an earlier decision in THIS attempt chose `chose`. */
export type LineVariant = {chose: string; text: Text};
export type Signal = -1 | 1;
export type Reply = {
  id: string; text: Text; next: string; delta: Metrics; later?: {at: string; delta: Metrics; text: Text}[];
  minimumMetrics?: Metrics; signals: Partial<Record<CompetencyKey, Signal>>; feedback: Text;
};
export type Turn = {id: string; speaker: string; line: Text; memory?: LineVariant[]; hint?: Text; terminal?: boolean; replies: Reply[]};
export type Conversation = {id: string; version: number; title: Text; brief: Text; cast: Character[]; initial: Metrics; start: string; turns: Turn[]};
export type Difficulty = 'guided' | 'standard';

function fail(code: string): never { throw new Error(code); }
const LOCALES: ConvLocale[] = ['es', 'en', 'pt', 'fr'];
function checkText(t: Text) { if (!t || !LOCALES.every(l => typeof t[l] === 'string' && t[l].trim())) fail('INVALID_CONVERSATION_TEXT'); }

/** Compile to the engine's Scenario. Labels are opaque ids: localized text never enters the engine. */
export function compileConversation(c: Conversation): Scenario {
  const cast = new Set(c.cast.map(x => x.id));
  const ids = new Set<string>();
  for (const t of c.turns) {
    if (!cast.has(t.speaker)) fail('INVALID_CONVERSATION_SPEAKER');
    checkText(t.line); if (t.hint) checkText(t.hint);
    for (const r of t.replies) {
      if (ids.has(r.id)) fail('DUPLICATE_REPLY_ID'); ids.add(r.id);
      checkText(r.text); checkText(r.feedback); for (const l of r.later ?? []) checkText(l.text);
    }
  }
  for (const t of c.turns) for (const v of t.memory ?? []) { if (!ids.has(v.chose)) fail('INVALID_MEMORY_REFERENCE'); checkText(v.text); }
  checkText(c.title); checkText(c.brief);
  const scenario: Scenario = {id: c.id, version: c.version, start: c.start, initial: {...c.initial},
    nodes: c.turns.map(t => ({id: t.id, title: t.id, terminal: !!t.terminal, choices: t.replies.map(r => ({
      id: r.id, label: r.id, next: r.next, delta: {...r.delta}, ...(r.minimumMetrics ? {minimumMetrics: {...r.minimumMetrics}} : {}),
      later: (r.later ?? []).map(l => ({at: l.at, delta: {...l.delta}}))}))}))};
  validateScenario(scenario);
  return scenario;
}

export type HistoryEntry = {
  sequence: number; speaker: Character; line: string; reply: string; reason: string;
  /** Engine-computed metric change at this step (immediate + delayed effects that surfaced here). */
  changes: Metrics; delayed: string[];
};
export type CompetencyFinding = {key: CompetencyKey; positive: number[]; negative: number[]};
export type ConversationView = {
  contractVersion: typeof CONVERSATION_CONTRACT_VERSION;
  conversation: string; version: number; difficulty: Difficulty; evidenceClass: 'simulation';
  title: string; brief: string;
  current: {turn: string; speaker: Character; line: string; hint: string | null; replies: {id: string; text: string}[]} | null;
  history: HistoryEntry[]; metrics: Metrics; finished: boolean;
  /** Only after the conversation ends: per-competency signals with the decisions that support them. */
  evaluation: {findings: CompetencyFinding[]; feedback: {sequence: number; text: string}[]} | null;
};

const lineFor = (t: Turn, state: State, locale: ConvLocale, upTo = state.events.length) => {
  const chosen = new Set(state.events.slice(0, upTo).map(e => e.choice));
  return (t.memory ?? []).find(v => chosen.has(v.chose))?.text[locale] ?? t.line[locale];
};

/** Server-side replay of client-held commands; returns a spoiler-safe view (no future deltas, effects or nodes). */
export function conversationView(c: Conversation, commands: Command[], locale: ConvLocale, difficulty: Difficulty): ConversationView {
  if (!LOCALES.includes(locale) || !['guided', 'standard'].includes(difficulty)) fail('INVALID_CONVERSATION_REQUEST');
  const scenario = compileConversation(c);
  const state = replay(scenario, commands);
  const turns = new Map(c.turns.map(t => [t.id, t])), cast = new Map(c.cast.map(x => [x.id, x]));
  const replies = new Map(c.turns.flatMap(t => t.replies.map(r => [r.id, r] as const)));
  const laterText = new Map<string, string>();
  state.events.forEach(e => replies.get(e.choice)!.later?.forEach((l, i) => laterText.set(e.sequence + '-' + i, l.text[locale])));
  const history = state.events.map((e, i): HistoryEntry => {
    const t = turns.get(e.node)!, r = replies.get(e.choice)!;
    return {sequence: e.sequence, speaker: cast.get(t.speaker)!, line: lineFor(t, state, locale, i), reply: r.text[locale], reason: e.reason,
      changes: Object.fromEntries(Object.keys(e.after).filter(k => e.after[k] !== e.before[k]).map(k => [k, e.after[k] - e.before[k]])), delayed: e.triggered.map(k => laterText.get(k)!).filter(Boolean)};
  });
  const node = turns.get(state.node)!;
  const current = state.finished ? null : {turn: node.id, speaker: cast.get(node.speaker)!, line: lineFor(node, state, locale),
    hint: difficulty === 'guided' && node.hint ? node.hint[locale] : null,
    replies: node.replies.filter(r => choiceEligible(scenario.nodes.find(n => n.id === node.id)!.choices.find(x => x.id === r.id)!, state.metrics))
      .map(r => ({id: r.id, text: r.text[locale]}))};
  let evaluation: ConversationView['evaluation'] = null;
  if (state.finished) {
    const map = new Map<CompetencyKey, CompetencyFinding>();
    for (const e of state.events) for (const [k, s] of Object.entries(replies.get(e.choice)!.signals) as [CompetencyKey, Signal][]) {
      const f = map.get(k) ?? {key: k, positive: [], negative: []}; (s > 0 ? f.positive : f.negative).push(e.sequence); map.set(k, f);
    }
    evaluation = {findings: [...map.values()].sort((a, b) => a.key.localeCompare(b.key)),
      feedback: state.events.map(e => ({sequence: e.sequence, text: replies.get(e.choice)!.feedback[locale]}))};
  }
  const final = node.terminal ? {turn: node.id, speaker: cast.get(node.speaker)!, line: lineFor(node, state, locale)} : null;
  return {contractVersion: CONVERSATION_CONTRACT_VERSION, conversation: c.id, version: c.version, difficulty, evidenceClass: 'simulation',
    title: c.title[locale], brief: c.brief[locale],
    current: current ?? (final ? {...final, hint: null, replies: []} : null), history, metrics: {...state.metrics}, finished: state.finished, evaluation};
}

/**
 * Extension point for a future conversational model (free-text interpretation, generated lines).
 * Disabled by default; any adapter must run behind an explicit budget and may only PROPOSE an
 * existing reply id — the engine still decides. v1 ships only the null adapter (no external cost).
 */
export type ConversationBudget = {maxCallsPerAttempt: number; maxInputChars: number; monthlyCostCapUsd: number};
export const DEFAULT_CONVERSATION_BUDGET: ConversationBudget = {maxCallsPerAttempt: 0, maxInputChars: 0, monthlyCostCapUsd: 0};
export interface ConversationModelAdapter {
  readonly id: string;
  proposeReply(input: {conversation: string; turn: string; freeText: string; allowed: readonly string[]}): Promise<{replyId: string | null}>;
}
export const nullConversationAdapter: ConversationModelAdapter = {id: 'none', async proposeReply() { return {replyId: null}; }};
export function adapterAllowed(budget: ConversationBudget, used: {calls: number; spentUsd: number}, freeText: string): boolean {
  return budget.maxCallsPerAttempt > 0 && used.calls < budget.maxCallsPerAttempt && used.spentUsd < budget.monthlyCostCapUsd &&
    freeText.length <= budget.maxInputChars;
}
export function conversationEnabled(env: Record<string, string | undefined> = process.env) {
  return env.CODEZERO_PRISMA_CONVERSATION === '1';
}
