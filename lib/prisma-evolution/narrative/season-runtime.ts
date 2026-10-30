/**
 * Season orchestration, periodic reflection and authorised attempt comparison.
 * Every derived value is recomputed from stored commands + compiled scenario;
 * nothing here trusts client-supplied metrics, flags or relations.
 */
import {replay,type Command,type State} from '../../detroid/engine.ts';
import {EMPTY_WORLD,compileChapter,contentHash,foldWorld,text,type CompiledChapter} from './compiler.ts';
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
export function replaySeason(season: readonly AuthoredChapter[], attempt: SeasonAttempt, resolve?: (index: number, key: string, version: number) => AuthoredChapter|null): ReplayedChapter[] {
  let world = EMPTY_WORLD; const out: ReplayedChapter[] = [];
  attempt.runs.forEach((run, i) => {
    const current = season[i];
    if (!current || current.key !== run.chapterKey) throw new Error('CHAPTER_ORDER');
    const ch = run.version === current.contentVersion ? current : resolve?.(i, run.chapterKey, run.version);
    if (!ch || ch.key !== run.chapterKey || ch.contentVersion !== run.version) throw new Error('VARIANT_MISMATCH');
    if (!(ch === current ? PLAYABLE : REPLAYABLE).includes(ch.status)) throw new Error('CHAPTER_NOT_PLAYABLE');
    const compiled = compileChapter(ch, {role: attempt.role, experience: attempt.experience, world});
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
  const newLessons = played.worldAfter.lessons.slice(played.worldBefore.lessons.length).map(l => text(l.text, locale));
  const newHooks = played.worldAfter.hooks.slice(played.worldBefore.hooks.length);
  const prompts = [
    ...unknowns.map(u => 'Decidiste sin conocer: ' + u + '. ¿Qué pregunta lo habría aclarado?'),
    ...(delayed ? ['Una decisión anterior tuvo efecto ' + delayed + ' vez/veces más adelante. ¿La anticipaste?'] : []),
    ...(recoveryVisited ? ['Entraste en una ruta de recuperación. ¿Qué te hizo detenerte?'] : []),
  ];
  const domains = new Set(played.state.events.flatMap(e => played.compiled.choices.get(e.node + ':' + e.choice)?.domains ?? []));
  const missing = (['customer','ethics','finance','operations','leadership','commercial'] as const).filter(d => !domains.has(d));
  const recommendation = newLessons.length
    ? 'Practica de nuevo el punto: ' + newLessons[0]
    : missing.length ? 'En el próximo capítulo considera explícitamente la dimensión: ' + missing[0] + '.'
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
export function localizationCoverage(season: readonly AuthoredChapter[], locale: Exclude<Locale,'es-MX'>) {
  const all: LocalizedText[] = [];
  for (const ch of season) { all.push(ch.title); for (const n of ch.nodes) { all.push(n.title); for (const c of n.choices) all.push(c.label); } }
  const translated = all.filter(t => t[locale] !== undefined).length;
  return {locale, total: all.length, translated, ratio: Math.round((translated / all.length) * 1000) / 1000};
}

/** Editorial fingerprint: a published chapter's content may never change under the same version. */
export function chapterFingerprint(ch: AuthoredChapter): string {
  return contentHash({...ch, status: undefined});
}
