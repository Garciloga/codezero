/**
 * Season orchestration, periodic reflection and authorised attempt comparison.
 * Every derived value is recomputed from stored commands + compiled scenario;
 * nothing here trusts client-supplied metrics, flags or relations.
 */
import {learnerView,replay,type Command,type Scenario,type State} from '../../detroid/engine.ts';
import {EMPTY_WORLD,compileChapter,contentHash,foldWorld,text,type CompiledChapter} from './compiler.ts';
import {chapterStrings} from './i18n.ts';
import {EN_DOMAINS,EN_UNKNOWNS,ES_DOMAINS} from './translations/en-generated.ts';
import type {AuthoredChapter,EditorialStatus,ExperienceBand,Locale,LocalizedText,NarrativeRole,WorldState} from './types.ts';

export type ChapterRun = Readonly<{chapterKey: string; scenarioId: string; version: number; commands: readonly Command[]}>;

export type SeasonAttempt = Readonly<{
  attemptId: string;
  role: NarrativeRole;
  experience: ExperienceBand;
  runs: readonly ChapterRun[];
  /** Comparison requires explicit consent of the participant for this attempt. */
  comparisonAuthorized: boolean;
}>;

export type ReplayedChapter = Readonly<{chapter: AuthoredChapter; compiled: CompiledChapter; state: State; worldBefore: WorldState; worldAfter: WorldState}>;

/** Playable chapters must be approved or published. Drafts never reach a participant. */
export const PLAYABLE: readonly EditorialStatus[] = ['approved','published'];

/** Retired versions may replay stored attempts; they never start new ones. */
export const REPLAYABLE: readonly EditorialStatus[] = ['approved','published','retired'];

/**
 * `resolve` maps a stored run to the exact chapter version it was played on
 * (see history.ts). Without it only the arc's current versions are accepted.
 */
export function replaySeason(season: readonly AuthoredChapter[], attempt: SeasonAttempt, resolve?: (index: number, key: string, version: number) => AuthoredChapter|null, locale: Locale = 'es-MX'): ReplayedChapter[] {
  let world = EMPTY_WORLD; const out: ReplayedChapter[] = [];
  attempt.runs.forEach((run, i) => {
    const current = season[i];
    if (!current || current.key !== run.chapterKey) throw new Error('CHAPTER_ORDER');
    const ch = run.version === current.contentVersion ? current : resolve?.(i, run.chapterKey, run.version);
    if (!ch || ch.key !== run.chapterKey || ch.contentVersion !== run.version) throw new Error('VARIANT_MISMATCH');
    if (!(ch === current ? PLAYABLE : REPLAYABLE).includes(ch.status)) throw new Error('CHAPTER_NOT_PLAYABLE');
    const compiled = compileChapter(ch, {role: attempt.role, experience: attempt.experience, world}, locale, chapterStrings(ch.key, locale));
    if (compiled.scenario.id !== run.scenarioId || compiled.scenario.version !== run.version) throw new Error('VARIANT_MISMATCH');
    const state = replay(compiled.scenario, [...run.commands]);
    const worldAfter = state.finished ? foldWorld(ch, compiled, state, world) : world;
    out.push({chapter: ch, compiled, state, worldBefore: world, worldAfter});
    if (!state.finished && i < attempt.runs.length - 1) throw new Error('CHAPTER_NOT_FINISHED');
    world = worldAfter;
  });
  return out;
}

export type Reflection = Readonly<{
  chapterKey: string;
  prompts: readonly string[];
  delayedConsequences: number;
  recoveryVisited: boolean;
  lessons: readonly string[];
  upcoming: readonly Readonly<{month: number; summary: string}>[];
  recommendation: string;
}>;

/** Periodic reflection after each chapter: what was unknown, what came back later, what to try. */
export function reflect(_season: readonly AuthoredChapter[], played: ReplayedChapter, locale: Locale = 'es-MX'): Reflection {
  const ch = played.chapter;
  const visited = new Set(played.state.events.map(e => e.node));
  const unknowns = ch.nodes.filter(n => visited.has(n.id)).flatMap(n => n.unknowns ?? []);
  const delayed = played.state.events.reduce((n, e) => n + e.triggered.length, 0);
  const recoveryVisited = ch.nodes.some(n => n.kind === 'recovery' && visited.has(n.id));
  const en = locale === 'en', strings = chapterStrings(ch.key, locale);
  const lessonText = (l: {chapter: string; choice: string; text: LocalizedText}) => {
    const node = ch.nodes.find(n => n.choices.some(c => c.id === l.choice));
    return (en && l.chapter === ch.key && node && strings?.['l.' + node.id + '.' + l.choice]) || text(l.text, locale);
  };
  const newLessons = played.worldAfter.lessons.slice(played.worldBefore.lessons.length).map(lessonText);
  const newHooks = played.worldAfter.hooks.slice(played.worldBefore.hooks.length);
  const prompts = en ? [
    ...unknowns.map(u => 'You decided without knowing ' + (EN_UNKNOWNS[u] ?? u) + '. Which question would have cleared it up?'),
    ...(delayed ? ['An earlier decision had an effect ' + delayed + ' time(s) later on. Did you see it coming?'] : []),
    ...(recoveryVisited ? ['You took a recovery path. What made you stop?'] : []),
  ] : [
    ...unknowns.map(u => 'Decidiste sin conocer: ' + u + '. ¿Qué pregunta lo habría aclarado?'),
    ...(delayed ? ['Una decisión anterior tuvo efecto ' + delayed + ' vez/veces más adelante. ¿La anticipaste?'] : []),
    ...(recoveryVisited ? ['Entraste en una ruta de recuperación. ¿Qué te hizo detenerte?'] : []),
  ];
  const domains = new Set(played.state.events.flatMap(e => played.compiled.choices.get(e.node + ':' + e.choice)?.domains ?? []));
  const missing = (['customer','ethics','finance','operations','leadership','commercial'] as const).filter(d => !domains.has(d));
  const recommendation = en
    ? newLessons.length ? 'Practise this point again: ' + newLessons[0]
      : missing.length ? 'In the next chapter, explicitly consider the ' + EN_DOMAINS[missing[0]] + ' dimension.'
      : 'You covered every dimension; try the chapter from another role in exploration mode.'
    : newLessons.length ? 'Practica de nuevo el punto: ' + newLessons[0]
      : missing.length ? 'En el próximo capítulo considera explícitamente la dimensión: ' + ES_DOMAINS[missing[0]] + '.'
      : 'Integraste todas las dimensiones; prueba el capítulo desde otro puesto en modo exploración.';
  return {chapterKey: ch.key, prompts, delayedConsequences: delayed, recoveryVisited, lessons: newLessons,
    upcoming: newHooks.map(h => ({month: h.month, summary: text(h.summary, locale)})), recommendation};
}

export type AttemptComparison = Readonly<{
  chapters: readonly Readonly<{chapterKey: string; sameVariant: boolean; divergedAt: string|null; metricDelta: Readonly<Record<string, number>>}>[];
  flagsOnlyA: readonly string[];
  flagsOnlyB: readonly string[];
  relationDelta: Readonly<Record<string, number>>;
}>;

/** Compare two attempts of the same participant; both must be explicitly authorised. */
export function compareAttempts(season: readonly AuthoredChapter[], a: SeasonAttempt, b: SeasonAttempt, resolve?: (index: number, key: string, version: number) => AuthoredChapter|null): AttemptComparison {
  if (!a.comparisonAuthorized || !b.comparisonAuthorized) throw new Error('COMPARISON_NOT_AUTHORIZED');
  const ra = replaySeason(season, a, resolve), rb = replaySeason(season, b, resolve);
  const chapters = ra.slice(0, rb.length).map((x, i) => {
    const y = rb[i]; const ea = x.state.events, eb = y.state.events;
    let divergedAt: string|null = null;
    for (let k = 0; k < Math.max(ea.length, eb.length); k++) if (ea[k]?.choice !== eb[k]?.choice || ea[k]?.node !== eb[k]?.node) { divergedAt = ea[k]?.node ?? eb[k]?.node ?? null; break; }
    const metricDelta: Record<string, number> = {};
    for (const k of Object.keys(x.state.metrics)) metricDelta[k] = (y.state.metrics[k] ?? 0) - x.state.metrics[k];
    return {chapterKey: x.compiled.chapterKey, sameVariant: x.compiled.variant === y.compiled.variant, divergedAt, metricDelta};
  });
  const wa = ra.at(-1)?.worldAfter ?? EMPTY_WORLD, wb = rb.at(-1)?.worldAfter ?? EMPTY_WORLD;
  const relationDelta: Record<string, number> = {};
  for (const k of new Set([...Object.keys(wa.relations), ...Object.keys(wb.relations)])) relationDelta[k] = (wb.relations[k] ?? 0) - (wa.relations[k] ?? 0);
  return {chapters, flagsOnlyA: wa.flags.filter(f => !wb.flags.includes(f)), flagsOnlyB: wb.flags.filter(f => !wa.flags.includes(f)), relationDelta};
}

/** Locale coverage report: missing strings fall back to es-MX and are listed, never invented. */
/**
 * Locale coverage: inline translations plus the locale's overlay. Missing strings
 * fall back to es-MX and are listed by key, never invented.
 */
export function localizationCoverage(season: readonly AuthoredChapter[], locale: Exclude<Locale,'es-MX'>) {
  let total = 0, translated = 0; const missing: string[] = [];
  const check = (chapter: string, key: string, value: LocalizedText) => {
    total++;
    if (value[locale] !== undefined || chapterStrings(chapter, locale)?.[key]) translated++; else missing.push(chapter + ':' + key);
  };
  for (const ch of season) {
    check(ch.key, 'title', ch.title);
    for (const n of ch.nodes) {
      check(ch.key, 'n.' + n.id, n.title);
      for (const c of n.choices) {
        check(ch.key, 'c.' + n.id + '.' + c.id, c.label);
        if (c.carry?.lesson) check(ch.key, 'l.' + n.id + '.' + c.id, c.carry.lesson);
      }
    }
  }
  return {locale, total, translated, missing, ratio: Math.round((translated / total) * 1000) / 1000};
}

/** Editorial fingerprint: a published chapter's content may never change under the same version. */
export function chapterFingerprint(ch: AuthoredChapter): string {
  return contentHash({...ch, status: undefined});
}

export type PeriodProfile = Readonly<{
  chapters: number;
  decisions: number;
  domains: Readonly<Record<string, number>>;
  recoveryVisits: number;
  delayedConsequences: number;
  lessons: number;
  averageConfidence: number;
  guidedShare: number;
}>;

export type SemesterReview = Readonly<{
  first: PeriodProfile;
  second: PeriodProfile;
  newDomains: readonly string[];
  droppedDomains: readonly string[];
  observations: readonly string[];
}>;

function profile(played: readonly ReplayedChapter[]): PeriodProfile {
  const domains: Record<string, number> = {};
  let decisions = 0, confidence = 0, guided = 0, delayed = 0, recovery = 0, lessons = 0;
  for (const p of played) {
    const recoveryNodes = new Set(p.chapter.nodes.filter(n => n.kind === 'recovery').map(n => n.id));
    for (const e of p.state.events) {
      decisions++; confidence += e.confidence; if (e.assistance === 'guided') guided++;
      delayed += e.triggered.length; if (recoveryNodes.has(e.node)) recovery++;
      for (const d of p.compiled.choices.get(e.node + ':' + e.choice)?.domains ?? []) domains[d] = (domains[d] ?? 0) + 1;
    }
    lessons += p.worldAfter.lessons.length - p.worldBefore.lessons.length;
  }
  return {chapters: played.length, decisions, domains, recoveryVisits: recovery, delayedConsequences: delayed, lessons,
    averageConfidence: decisions ? Math.round(confidence / decisions) : 0, guidedShare: decisions ? Math.round((guided / decisions) * 100) / 100 : 0};
}

/**
 * Evidence-based comparison of two periods of the same attempt (default: months
 * 1–3 vs 4–6). Describes behaviour in the fictional case, never a grade of the person.
 */
export function semesterReview(played: readonly ReplayedChapter[], split = 9, end = 18, locale: Locale = 'es-MX'): SemesterReview {
  const en = locale === 'en';
  if (played.length < end) throw new Error('SEMESTER_INCOMPLETE');
  const first = profile(played.slice(0, split)), second = profile(played.slice(split, end));
  const newDomains = Object.keys(second.domains).filter(d => !first.domains[d]).sort();
  const droppedDomains = Object.keys(first.domains).filter(d => !second.domains[d]).sort();
  const observations: string[] = [];
  const arrow = (a: number, b: number) => a + ' → ' + b;
  if (second.lessons < first.lessons) observations.push(en ? 'You generated fewer mistake lessons in the second quarter (' + arrow(first.lessons, second.lessons) + ').' : 'Generaste menos lecciones por error en el segundo trimestre (' + arrow(first.lessons, second.lessons) + ').');
  if (second.lessons > first.lessons) observations.push(en ? 'The second quarter brought more mistakes with lessons (' + arrow(first.lessons, second.lessons) + '): check whether the risks were higher or a pattern repeated.' : 'El segundo trimestre trajo más errores con lección (' + arrow(first.lessons, second.lessons) + '): revisa si los riesgos fueron mayores o si se repitió un patrón.');
  if (second.delayedConsequences !== first.delayedConsequences) observations.push((en ? 'Delayed consequences: ' : 'Consecuencias diferidas: ') + arrow(first.delayedConsequences, second.delayedConsequences) + '.');
  if (Math.abs(second.averageConfidence - first.averageConfidence) >= 10) observations.push(en ? 'Your average confidence changed from ' + first.averageConfidence + ' to ' + second.averageConfidence + '.' : 'Tu confianza promedio cambió de ' + first.averageConfidence + ' a ' + second.averageConfidence + '.');
  for (const d of newDomains) observations.push(en ? 'You started considering the ' + EN_DOMAINS[d] + ' dimension.' : 'Empezaste a considerar la dimensión ' + ES_DOMAINS[d] + '.');
  for (const d of droppedDomains) observations.push(en ? 'You stopped considering the ' + EN_DOMAINS[d] + ' dimension.' : 'Dejaste de considerar la dimensión ' + ES_DOMAINS[d] + '.');
  if (!observations.length) observations.push(en ? 'Your way of deciding was stable across quarters; pick one dimension to practise on purpose.' : 'Tu forma de decidir fue estable entre trimestres; elige una dimensión para practicar a propósito.');
  return {first, second, newDomains, droppedDomains, observations};
}

function labelOf(s: Scenario, node: string, choice: string) {
  return s.nodes.find(n => n.id === node)?.choices.find(c => c.id === choice)?.label ?? choice;
}

export type Exploration = Readonly<{
  chapterKey: string;
  asRole: NarrativeRole;
  originalRole: NarrativeRole;
  node: ReturnType<typeof learnerView>;
  /** Choices only the explored role could see at the nodes both perspectives visited. */
  exclusiveChoices: readonly Readonly<{node: string; choices: readonly string[]}>[];
  original: readonly Readonly<{node: string; choice: string; label: string}>[];
  explored: readonly Readonly<{node: string; choice: string; label: string}>[];
  metricDelta: Readonly<Record<string, number>>|null;
}>;

/**
 * Exploration mode: replay a chapter the participant already finished, with the
 * SAME accumulated world but another role's perspective. Pure and read-only:
 * nothing is folded into the attempt, no hook is resolved, nothing is stored.
 */
export function exploreChapter(season: readonly AuthoredChapter[], attempt: SeasonAttempt, chapterKey: string, asRole: NarrativeRole, commands: readonly Command[], resolve?: (index: number, key: string, version: number) => AuthoredChapter|null, locale: Locale = 'es-MX'): Exploration {
  const played = replaySeason(season, attempt, resolve, locale);
  const index = played.findIndex(p => p.chapter.key === chapterKey);
  if (index < 0 || !played[index].state.finished) throw new Error('EXPLORATION_FORBIDDEN');
  if (asRole === attempt.role) throw new Error('INVALID_EXPLORATION');
  const base = played[index];
  const compiled = compileChapter(base.chapter, {role: asRole, experience: attempt.experience, world: base.worldBefore}, locale, chapterStrings(base.chapter.key, locale));
  const state = replay(compiled.scenario, [...commands]);
  const own = new Map(base.compiled.scenario.nodes.map(n => [n.id, new Set(n.choices.map(c => c.id))]));
  const exclusiveChoices = compiled.scenario.nodes
    .filter(n => own.has(n.id))
    .map(n => ({node: n.id, choices: n.choices.map(c => c.id).filter(c => !own.get(n.id)!.has(c))}))
    .filter(x => x.choices.length);
  let metricDelta: Record<string, number>|null = null;
  if (state.finished) { metricDelta = {}; for (const k of Object.keys(state.metrics)) metricDelta[k] = state.metrics[k] - base.state.metrics[k]; }
  return {chapterKey, asRole, originalRole: attempt.role, node: learnerView(compiled.scenario, [...commands]), exclusiveChoices,
    original: base.state.events.map(e => ({node: e.node, choice: e.choice, label: labelOf(base.compiled.scenario, e.node, e.choice)})),
    explored: state.events.map(e => ({node: e.node, choice: e.choice, label: labelOf(compiled.scenario, e.node, e.choice)})), metricDelta};
}

export type YearReview = Readonly<{
  month1: PeriodProfile;
  month12: PeriodProfile;
  /** The year opens and closes with the same dilemma: a date asked before the scope is known. */
  sameDilemma: Readonly<{month1: string; month12: string; changed: boolean}>|null;
  pendingHooks: number;
  observations: readonly string[];
}>;

const PROMISE_FIRST = new Set(['back-raul','promise-date']);

/** Month 1 vs month 12 of a completed arc, from replayed evidence only. */
export function yearReview(played: readonly ReplayedChapter[], locale: Locale = 'es-MX'): YearReview {
  const en = locale === 'en';
  if (played.length < 36 || !played[35].state.finished) throw new Error('YEAR_INCOMPLETE');
  const month1 = profile(played.slice(0, 3)), month12 = profile(played.slice(33, 36));
  const first = played[0].state.events[0]?.choice, last = played[34].state.events[0]?.choice;
  const sameDilemma = first && last ? {month1: first, month12: last, changed: PROMISE_FIRST.has(first) !== PROMISE_FIRST.has(last)} : null;
  const observations: string[] = [];
  if (sameDilemma) {
    if (PROMISE_FIRST.has(first!) && !PROMISE_FIRST.has(last!)) observations.push(en ? 'In month 1 you committed to an unestimated date; in month 12, faced with a similar request, you asked first.' : 'En el mes 1 comprometiste una fecha sin estimar; en el mes 12, ante un pedido parecido, preguntaste antes.');
    else if (!PROMISE_FIRST.has(first!) && PROMISE_FIRST.has(last!)) observations.push(en ? 'In month 12 you promised an unestimated date, something you avoided in month 1. Look at what changed.' : 'En el mes 12 prometiste una fecha sin estimar, algo que en el mes 1 evitaste. Revisa qué cambió.');
    else observations.push(en ? 'Faced with the same kind of request, you decided the same way in month 1 and month 12.' : 'Ante el mismo tipo de pedido decidiste igual en el mes 1 y en el mes 12.');
  }
  const d1 = Object.keys(month1.domains).length, d12 = Object.keys(month12.domains).length;
  if (d12 !== d1) observations.push(en ? 'Dimensions considered: ' + d1 + ' in month 1 → ' + d12 + ' in month 12.' : 'Dimensiones consideradas: ' + d1 + ' en el mes 1 → ' + d12 + ' en el mes 12.');
  if (month12.lessons !== month1.lessons) observations.push((en ? 'Mistake lessons: ' : 'Lecciones por error: ') + month1.lessons + ' → ' + month12.lessons + '.');
  const pendingHooks = played[35].worldAfter.hooks.length;
  return {month1, month12, sameDilemma, pendingHooks, observations};
}
