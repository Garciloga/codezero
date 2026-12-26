/**
 * Prisma Evolution 2.0 · Frente 1 (Clientes y Operaciones) — chapter builder.
 *
 * Turns compact, editorially authored chapter specs into `AuthoredChapter`s of
 * the existing narrative contract (types.ts). It does NOT modify the engine,
 * compiler or the six base chapters of position-trees.ts: chapters 7–36 are
 * appended after them, share the same seasonId and consume the base debt flags.
 *
 * Every chapter has three decision moments (opening, conflict, close-out), an
 * optional `legacy` recovery node that only exists when an earlier promise is
 * still open in the world, outcome rules that carry measurable strain forward,
 * and a terminal post-decision review. Status is always DRAFT.
 *
 * All companies, people and indicators are fictional and describe the case,
 * never the participant's job performance.
 */
import type {AuthoredChapter, AuthoredChoice, AuthoredNode, Condition, Domain, FutureHook, NarrativeRole, OutcomeRule} from '../../narrative/types.ts';
import type {Metrics} from '../../../detroid/engine.ts';
import type {CareerPositionKey} from '../../../career-guidance.ts';

export const F1_CONTENT_VERSION = 1;
export const F1_FIRST_ORDER = 7;
export const F1_CHAPTERS_PER_POSITION = 30;
const T = (s: string) => ({'es-MX': s} as const);

/** Decision styles: each maps to an honest trade-off, never a free lunch. */
export type Style = 'rigor'|'speed'|'ally'|'guard'|'ethic'|'trade'|'escalate'|'repair';
const STYLE: Record<Style, {delta: Metrics; domains: readonly Domain[]; main: number}> = {
  rigor:   {delta:{quality:5,evidence:6,capacity:-6},            domains:['operations','ethics'],     main:3},
  speed:   {delta:{capacity:6,risk:7,quality:-4},                domains:['operations','finance'],    main:-2},
  ally:    {delta:{trust:6,capacity:-4,evidence:2},              domains:['leadership','customer'],   main:2},
  guard:   {delta:{risk:-6,trust:-3,capacity:-2},                domains:['ethics','finance'],        main:1},
  ethic:   {delta:{evidence:5,trust:4,capacity:-5,risk:-3},      domains:['ethics','customer'],       main:2},
  trade:   {delta:{capacity:4,trust:-2,risk:3,evidence:1},       domains:['finance','commercial'],    main:1},
  escalate:{delta:{evidence:4,capacity:-3,trust:2,risk:-2},      domains:['leadership','operations'], main:1},
  repair:  {delta:{risk:-8,trust:6,evidence:4,capacity:-6},      domains:['ethics','leadership'],     main:3},
};

export type Opt = Readonly<{
  id: string; style: Style; label: string;
  /** Position-specific indicator deltas (must be declared in the profile). */
  m?: Metrics;
  /** Plants a namespaced promise/debt flag + pending hook that later chapters consume. */
  plant?: string;
  lesson?: string;
  /** Resource gate: option disappears when the case lacks capacity/evidence. */
  min?: Metrics;
  roles?: readonly NarrativeRole[];
}>;

export type ChapterSpec = Readonly<{
  title: string;
  context: string;
  unknowns: readonly [string, string];
  open: readonly [Opt, Opt, Opt];
  conflict: Readonly<{title: string; options: readonly Opt[]}>;
  closeOut: Readonly<{title: string; options: readonly Opt[]}>;
  review: string;
  /** Consumes an earlier flag: local key, or a base-arc flag such as `debt_3`. */
  legacy?: Readonly<{from: string; title: string; repair: string; contain: string}>;
  /** Extra starting pressure when earlier flags are present (keys like `legacy.from`). */
  pressure?: readonly Readonly<{from: string; delta: Metrics}>[];
}>;

export type PositionProfile = Readonly<{
  position: CareerPositionKey;
  label: string;
  /** Main metric of the base arc (position-trees.ts) — kept for continuity. */
  metric: string;
  /** Two simulation-specific indicators unique to this tree. */
  indicators: readonly [string, string];
  domain: Domain;
  /** Fictional client/employer used for the year. */
  setting: string;
}>;

/** Flag id for a local key (`promise_x`) or a base-arc debt (`debt_N`). */
export function flagId(p: PositionProfile, key: string): string {
  return /^debt_[1-6]$/.test(key) ? p.position + '_' + key : p.position + '_f1_' + key;
}
export function hookId(p: PositionProfile, key: string): string {
  const m = /^debt_([1-6])$/.exec(key);
  return m ? p.position + '_audit_' + m[1] : p.position + '_f1_' + key + '_hook';
}
export const strainFlag = (p: PositionProfile) => p.position + '_f1_strain';
export const monthOf = (order: number) => Math.ceil(order / 3);

function choice(p: PositionProfile, order: number, o: Opt, next: string, extra?: Partial<{nextWhen: AuthoredChoice['nextWhen']; clear: string}>): AuthoredChoice {
  const s = STYLE[o.style];
  const delta: Record<string, number> = {...s.delta, [p.metric]: s.main};
  for (const [k, v] of Object.entries(o.m ?? {})) delta[k] = (delta[k] ?? 0) + v;
  const hooks: FutureHook[] = o.plant ? [{id: hookId(p, o.plant), month: Math.min(12, monthOf(order) + 2),
    summary: T(p.label + ': un compromiso del mes ' + monthOf(order) + ' sigue abierto y puede volver.')}] : [];
  const carry = o.plant || o.lesson || extra?.clear ? {
    ...(o.plant ? {flags: [flagId(p, o.plant)], hooks} : {}),
    ...(extra?.clear ? {clearFlags: [flagId(p, extra.clear)], resolveHooks: [hookId(p, extra.clear)]} : {}),
    ...(o.lesson ? {lesson: T(o.lesson)} : {}),
  } : undefined;
  const when: Condition|undefined = o.roles ? {roles: o.roles} : undefined;
  return {id: o.id, label: T(o.label), next, delta,
    ...(extra?.nextWhen ? {nextWhen: extra.nextWhen} : {}),
    ...(o.min ? {minimumMetrics: o.min} : {}),
    ...(when ? {when} : {}),
    ...(carry ? {carry} : {}),
    domains: [...new Set([p.domain, ...s.domains])]};
}

export function buildChapter(p: PositionProfile, index: number, spec: ChapterSpec): AuthoredChapter {
  const order = F1_FIRST_ORDER + index, month = monthOf(order);
  const key = 'position-' + p.position + '-s' + order;
  const legacyFlag = spec.legacy ? flagId(p, spec.legacy.from) : null;
  const nextWhen = legacyFlag ? [{when: {flag: legacyFlag} as Condition, next: 'legacy'}] : undefined;
  const nodes: AuthoredNode[] = [
    {id: 'brief', kind: 'decision', title: T('Mes ' + month + ' · ' + p.setting + '. ' + spec.context),
      unknowns: [...spec.unknowns], choices: spec.open.map(o => choice(p, order, o, 'conflict', {nextWhen}))},
  ];
  if (spec.legacy) nodes.push({id: 'legacy', kind: 'recovery', when: {flag: legacyFlag!}, title: T(spec.legacy.title), choices: [
    choice(p, order, {id: 'honor', style: 'repair', label: spec.legacy.repair}, 'conflict', {clear: spec.legacy.from}),
    choice(p, order, {id: 'contain', style: 'trade', label: spec.legacy.contain}, 'conflict'),
  ]});
  nodes.push(
    {id: 'conflict', kind: 'decision', title: T(spec.conflict.title), choices: spec.conflict.options.map(o => choice(p, order, o, 'closeout'))},
    {id: 'closeout', kind: 'decision', title: T(spec.closeOut.title), choices: spec.closeOut.options.map(o => choice(p, order, o, 'review'))},
    {id: 'review', kind: 'close', terminal: true, title: T('Revisión posterior: ' + spec.review), choices: []},
  );
  const [a, b] = p.indicators;
  const initial: Metrics = {quality: 50, capacity: 65, risk: 20, trust: 50, evidence: 10, [p.metric]: 50, [a]: 50, [b]: 50};
  const outcomes: OutcomeRule[] = [
    {metric: p.metric, below: 48, carry: {flags: [strainFlag(p)], lesson: T('El indicador principal cerró bajo: la presión se arrastra al siguiente capítulo.')}},
    {metric: p.metric, atLeast: 58, carry: {clearFlags: [strainFlag(p)]}},
  ];
  const initialWhen = [
    {when: {flag: strainFlag(p)} as Condition, delta: {trust: -4, capacity: -5, [p.metric]: -3}},
    ...(legacyFlag ? [{when: {flag: legacyFlag} as Condition, delta: {risk: 6, [a]: -4}}] : []),
    ...(spec.pressure ?? []).map(x => ({when: {flag: flagId(p, x.from)} as Condition, delta: x.delta})),
  ];
  return {key, seasonId: 'position-' + p.position, order, contentVersion: F1_CONTENT_VERSION, status: 'draft',
    title: T(spec.title), competencies: [p.label, 'consecuencias diferidas', 'decisión con información incompleta'],
    initial, initialWhen, start: 'brief', nodes, outcomes};
}
