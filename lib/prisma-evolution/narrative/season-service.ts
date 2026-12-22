/**
 * Application service for playing an arc: start, view, decide, reflect.
 * Storage is a port (no Supabase, routes or plan permissions are touched here);
 * the HTTP/UI integrator supplies a repository and the authenticated actor.
 * The stored record holds only commands and compiled ids — every view is replayed.
 */
import {decide as engineDecide,learnerView,type Command} from '../../detroid/engine.ts';
import {EMPTY_WORLD,compileChapter,text} from './compiler.ts';
import {exploreChapter,reflect,replaySeason,semesterReview,yearReview,type ChapterRun,type SeasonAttempt} from './season-runtime.ts';
import type {AuthoredChapter,ExperienceBand,Locale,NarrativeRole} from './types.ts';
import type {ChapterResolver} from './history.ts';
import {projectCausalGraph} from '../causal-graph.ts';
import {seasonAnalytics} from '../season-analytics.ts';

const SEMESTER_CHAPTERS = 18;
const YEAR_CHAPTERS = 36;

export type StoredAttempt = SeasonAttempt & Readonly<{ownerId: string; revision: number}>;

export interface SeasonRepository {
  load(attemptId: string): Promise<StoredAttempt|null>;
  /** Must fail with REVISION_CONFLICT unless stored revision === expectedRevision. */
  save(attempt: StoredAttempt, expectedRevision: number|null): Promise<void>;
  /** Most recent attempts of the repository's actor (owner-only by construction). */
  listOwned?(limit: number): Promise<StoredAttempt[]>;
}

export function memoryRepository(): SeasonRepository {
  const rows = new Map<string, StoredAttempt>();
  return {
    async load(id) { return rows.get(id) ?? null; },
    async save(a, expected) {
      const cur = rows.get(a.attemptId);
      if ((cur?.revision ?? null) !== expected) throw new Error('REVISION_CONFLICT');
      rows.set(a.attemptId, structuredClone(a));
    },
    async listOwned(limit) { return [...rows.values()].slice(-limit).reverse().map(a => structuredClone(a)); },
  };
}

export function createSeasonService(arc: readonly AuthoredChapter[], repo: SeasonRepository, locale: Locale = 'es-MX', resolve?: ChapterResolver) {
  const replayAll = (a: SeasonAttempt) => replaySeason(arc, a, resolve);
  async function owned(attemptId: string, actorId: string) {
    const a = await repo.load(attemptId);
    if (!a || a.ownerId !== actorId) throw new Error('ATTEMPT_NOT_FOUND');
    return a;
  }
  function openRun(a: SeasonAttempt, index: number): ChapterRun {
    const played = replayAll(a);
    const world = played.at(-1)?.worldAfter;
    const ch = arc[index];
    const compiled = compileChapter(ch, {role: a.role, experience: a.experience, world: world ?? EMPTY_WORLD}, locale);
    return {chapterKey: ch.key, scenarioId: compiled.scenario.id, version: compiled.scenario.version, commands: []};
  }
  function view(a: StoredAttempt) {
    const played = replayAll(a);
    const current = played.at(-1)!;
    const ch = current.chapter;
    const finishedArc = current.state.finished && played.length === arc.length;
    return {
      attemptId: a.attemptId, revision: a.revision, role: a.role,
      chapter: {key: ch.key, order: played.length, of: arc.length, title: text(ch.title, locale)},
      node: learnerView(current.compiled.scenario, [...a.runs.at(-1)!.commands]),
      finishedArc,
      // Exploration targets: chapters already finished in this attempt.
      finishedChapters: played.filter(p => p.state.finished).map(p => ({key: p.chapter.key, title: text(p.chapter.title, locale)})),
      upcomingMonths: [...new Set(current.worldAfter.hooks.map(h => h.month))].sort((x, y) => x - y),
    };
  }
  return {
    async start(input: {attemptId: string; actorId: string; role: NarrativeRole; experience: ExperienceBand; comparisonAuthorized?: boolean}) {
      const base: SeasonAttempt = {attemptId: input.attemptId, role: input.role, experience: input.experience, runs: [], comparisonAuthorized: !!input.comparisonAuthorized};
      const a: StoredAttempt = {...base, runs: [openRun(base, 0)], ownerId: input.actorId, revision: 1};
      await repo.save(a, null);
      return view(a);
    },
    async view(attemptId: string, actorId: string) { return view(await owned(attemptId, actorId)); },
    /** Owner's own season attempts projected for personal analytics (simulation, never competency evidence). */
    async analytics(actorId: string, limit = 10) {
      const rows = ((await repo.listOwned?.(limit)) ?? []).filter(a => a.ownerId === actorId);
      return seasonAnalytics(rows.map(a => {
        try { return {attempt: a, played: replayAll(a)}; } catch { return null; }
      }).filter(x => x !== null), locale);
    },
    /** Owner's own attempts as resumable summaries, so a season continues on any device. */
    async list(actorId: string, limit = 20) {
      const rows = ((await repo.listOwned?.(limit)) ?? []).filter(a => a.ownerId === actorId);
      return {attempts: rows.flatMap(a => {
        try {
          const v = view(a);
          const decisions = a.runs.reduce((n, r) => n + r.commands.length, 0);
          return [{attemptId: v.attemptId, role: v.role, experience: a.experience, chapter: v.chapter, finishedArc: v.finishedArc, decisions}];
        } catch { return []; }
      })};
    },
    /** Read-only causal history of decisions already made; owner only, no spoilers. */
    async graph(attemptId: string, actorId: string) { return projectCausalGraph(replayAll(await owned(attemptId, actorId)), locale); },
    /** Read-only: never saves, never changes revision. */
    async explore(attemptId: string, actorId: string, chapterKey: string, asRole: NarrativeRole, commands: readonly Command[]) {
      if (commands.length > 50) throw new Error('INVALID_EXPLORATION');
      return exploreChapter(arc, await owned(attemptId, actorId), chapterKey, asRole, commands, resolve);
    },
    async decide(attemptId: string, actorId: string, expectedRevision: number, command: Command) {
      const a = await owned(attemptId, actorId);
      if (a.revision !== expectedRevision) throw new Error('REVISION_CONFLICT');
      const run = a.runs.at(-1)!;
      const scenario = replayAll(a).at(-1)!.compiled.scenario;
      const state = engineDecide(scenario, [...run.commands], command);
      let runs = [...a.runs.slice(0, -1), {...run, commands: [...run.commands, command]}];
      let reflection = null; let semester: readonly string[]|null = null; let year: readonly string[]|null = null;
      if (state.finished) {
        const draft = {...a, runs};
        const played = replayAll(draft);
        reflection = reflect(arc, played.at(-1)!, locale);
        // Semester review appears once, when the sixth month closes.
        if (played.length === SEMESTER_CHAPTERS) semester = semesterReview(played).observations;
        if (played.length === YEAR_CHAPTERS && played.length === arc.length) year = yearReview(played).observations;
        if (runs.length < arc.length) runs = [...runs, openRun(draft, runs.length)];
      }
      const next: StoredAttempt = {...a, runs, revision: a.revision + 1};
      await repo.save(next, a.revision);
      return {...view(next), reflection, semester, year};
    },
  };
}
