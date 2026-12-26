/**
 * Prisma Evolution 2.0 · Frente 2 (Comercial y Liderazgo) — chapter builder.
 *
 * Compiles compact, editorially authored chapter specs (chapters 7–36, months
 * 3–12) into the existing `AuthoredChapter` contract so they run unchanged on
 * the Detroid engine, the narrative compiler and the season service.
 *
 * Causality model:
 *  - An option can `plant` world flags. Every planted flag automatically gets a
 *    FutureHook whose month is the first later chapter that echoes it.
 *  - A chapter `echo` is conditioned on a flag: its initial metrics shift
 *    (initialWhen) and a dedicated consequence node appears only for learners
 *    whose history contains that flag. Learners without it never see the node.
 *  - Consequence nodes offer a repair (clears the flag, resolves the hook) or a
 *    defensible containment (keeps it, so later echoes still fire).
 *
 * Everything is fictional and DRAFT. No metric here describes a real person.
 */
import type {AuthoredChapter, AuthoredChoice, AuthoredNode, Condition, Domain, FutureHook} from '../../narrative/types.ts';
import type {Metrics} from '../../../detroid/engine.ts';

export const F2_CONTENT_VERSION = 1;
export const F2_FIRST_ORDER = 7;
export const F2_LAST_ORDER = 36;
export const F2_CHAPTERS_PER_POSITION = F2_LAST_ORDER - F2_FIRST_ORDER + 1;
export const F2_POSITIONS = ['account_manager','key_account_manager','sdr_bdr','account_executive','manager_team_lead'] as const;
export type F2Position = typeof F2_POSITIONS[number];

const T = (s: string) => ({'es-MX': s} as const);

/** Short metric keys used by authors: q quality, c capacity, r risk, t trust, e evidence, m primary, n secondary. */
export type D = Partial<Record<'q'|'c'|'r'|'t'|'e'|'m'|'n', number>>;
export type Opt = Readonly<{id: string; label: string; d: D; plant?: readonly string[]; clear?: readonly string[]; when?: Condition; lesson?: string; domains?: readonly Domain[]}>;
export type Echo = Readonly<{flag: string; s: string; d: D; fix: string; fixD?: D; hold: string; holdD?: D; also?: readonly string[]}>;
export type Spec = Readonly<{t: string; s: string; u: readonly string[]; o: readonly Opt[]; f: string; e?: readonly Echo[]; fo?: Pair}>;
export type Pair = readonly [readonly [string, D], readonly [string, D]];

export type RoleBook = Readonly<{
  position: F2Position; name: string; metric: string; secondary: string; domain: Domain;
  cast: Readonly<Record<string, string>>;
  followups: readonly Pair[];
  /** Extra brief option shown only to team_leader / admin session roles (same case, different lever). */
  roleOptions: Readonly<{team_leader: Opt; admin: Opt}>;
  /** Extra brief option for the `new` and `senior` experience bands. */
  experienceOptions?: Readonly<{new: Opt; senior: Opt}>;
  /** Per-chapter follow-ups (index 0 = chapter 7); overridden by a spec's own `fo`. */
  chapterFollowups?: readonly Pair[];
  chapters: readonly Spec[];
}>;

export const metricKeys = (b: RoleBook) => ({q:'quality',c:'capacity',r:'risk',t:'trust',e:'evidence',m:b.metric,n:b.secondary} as const);
function expand(b: RoleBook, d: D | undefined): Metrics {
  const k = metricKeys(b), out: Record<string, number> = {};
  for (const [s, v] of Object.entries(d ?? {})) if (v) out[k[s as keyof D]] = v as number;
  return out;
}

export const monthOf = (order: number) => Math.ceil(order / 3);
/** 1 (month 3–4) … 5 (month 11–12): conflict density grows with the calendar. */
export const tierOf = (order: number) => 1 + Math.floor((order - F2_FIRST_ORDER) / 6);
export const f2Key = (p: F2Position, order: number) => 'position-' + p + '-s' + order;

/** First chapter (order) after `from` that echoes `flag`, if any. */
export function firstEcho(b: RoleBook, flag: string, from: number): number | undefined {
  for (let i = 0; i < b.chapters.length; i++) {
    const order = F2_FIRST_ORDER + i;
    if (order > from && (b.chapters[i].e ?? []).some(e => e.flag === flag)) return order;
  }
  return undefined;
}
const hookId = (flag: string) => flag + '__hook';
function hookFor(b: RoleBook, flag: string, from: number): FutureHook[] {
  const at = firstEcho(b, flag, from);
  return at ? [{id: hookId(flag), month: monthOf(at), summary: T('Un compromiso de ' + b.name + ' tendrá efectos posteriores.')}] : [];
}

export function buildChapter(b: RoleBook, index: number): AuthoredChapter {
  const spec = b.chapters[index], order = F2_FIRST_ORDER + index, month = monthOf(order);
  const echoes = spec.e ?? [];
  const after = (i: number): Readonly<{when: Condition; next: string}>[] =>
    echoes.map((e, j) => ({e, j})).filter(x => x.j > i).map(x => ({when: {flag: x.e.flag}, next: 'echo-' + x.j}));
  const options: AuthoredChoice[] = spec.o.map(o => {
    const flags = o.plant ?? [];
    const carry = (flags.length || o.clear?.length || o.lesson) ? {
      ...(flags.length ? {flags, hooks: flags.flatMap(f => hookFor(b, f, order))} : {}),
      ...(o.clear?.length ? {clearFlags: o.clear, resolveHooks: o.clear.map(hookId)} : {}),
      ...(o.lesson ? {lesson: T(o.lesson)} : {}),
    } : undefined;
    const nextWhen = after(-1);
    return {id: o.id, label: T(o.label), next: 'followup', ...(nextWhen.length ? {nextWhen} : {}),
      delta: expand(b, o.d), ...(o.when ? {when: o.when} : {}), ...(carry ? {carry} : {}),
      domains: o.domains ?? [b.domain, 'finance']};
  });
  for (const role of ['team_leader', 'admin'] as const) {
    const r = b.roleOptions[role], nextWhen = after(-1);
    options.push({id: r.id, label: T(r.label), next: 'followup', ...(nextWhen.length ? {nextWhen} : {}),
      delta: expand(b, r.d), when: {roles: [role]}, domains: ['leadership', b.domain]});
  }
  for (const band of ['new', 'senior'] as const) {
    const r = b.experienceOptions?.[band]; if (!r) continue;
    const nextWhen = after(-1);
    options.push({id: r.id, label: T(r.label), next: 'followup', ...(nextWhen.length ? {nextWhen} : {}),
      delta: expand(b, r.d), when: {experience: [band]}, domains: [b.domain, 'ethics']});
  }
  const echoNodes: AuthoredNode[] = echoes.map((e, i) => {
    const nw = after(i), clears = [e.flag, ...(e.also ?? [])];
    return {id: 'echo-' + i, kind: 'recovery', when: {flag: e.flag}, title: T('Consecuencia: ' + e.s),
      choices: [
        {id: 'repair', label: T(e.fix), next: 'followup', ...(nw.length ? {nextWhen: nw} : {}),
          delta: expand(b, e.fixD ?? {r: -6, t: 4, c: -5, e: 3}),
          carry: {clearFlags: clears, resolveHooks: clears.map(hookId)}, domains: ['ethics', b.domain]},
        {id: 'contain', label: T(e.hold), next: 'followup', ...(nw.length ? {nextWhen: nw} : {}),
          delta: expand(b, e.holdD ?? {r: -2, c: 2, e: 1}), domains: ['operations', b.domain]},
      ]};
  });
  const pair = spec.fo ?? b.chapterFollowups?.[index] ?? b.followups[index % b.followups.length];
  const nodes: AuthoredNode[] = [
    {id: 'brief', kind: 'decision', title: T('Mes ' + month + ' · ' + spec.s), unknowns: [...spec.u], choices: options},
    ...echoNodes,
    {id: 'followup', kind: 'decision', title: T(spec.f), choices: pair.map((p, i) => ({
      id: i ? 'adjust' : 'hold-line', label: T(p[0]), next: 'close', delta: expand(b, p[1]),
      domains: [i ? 'leadership' : b.domain, i ? b.domain : 'ethics'] as Domain[]}))},
    {id: 'close', kind: 'close', terminal: true, title: T('Cierre del capítulo: registra supuestos, decisión y consecuencias esperadas.'), choices: []},
  ];
  return {key: f2Key(b.position, order), seasonId: 'position-' + b.position, order, contentVersion: F2_CONTENT_VERSION,
    status: 'draft', title: T('Mes ' + month + ' · ' + spec.t),
    competencies: [b.name, 'consecuencias acumuladas', 'nivel ' + tierOf(order)],
    initial: {quality: 50, capacity: 60, risk: 20 + tierOf(order) * 3, trust: 50, evidence: 10, [b.metric]: 50, [b.secondary]: 50},
    initialWhen: echoes.map(e => ({when: {flag: e.flag}, delta: expand(b, e.d)})),
    start: 'brief', nodes};
}

export function buildBook(b: RoleBook): readonly AuthoredChapter[] {
  if (b.chapters.length !== F2_CHAPTERS_PER_POSITION) throw new Error('F2_BOOK_SIZE:' + b.position + ':' + b.chapters.length);
  return Object.freeze(b.chapters.map((_, i) => buildChapter(b, i)));
}

/** Authoring helpers (keep specs compact and greppable). */
export const o = (id: string, label: string, d: D, plant?: readonly string[], extra?: Partial<Opt>): Opt => ({id, label, d, ...(plant ? {plant} : {}), ...(extra ?? {})});
export const echo = (flag: string, s: string, d: D, fix: string, hold: string, extra?: Partial<Echo>): Echo => ({flag, s, d, fix, hold, ...(extra ?? {})});
