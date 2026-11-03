/**
 * Prisma · position-tree persistence, versioning and consequence history (Phase 3, OFF).
 *
 * Reuses the existing season store (codezero_private.prisma_season_attempts via
 * prisma_season_attempt_store: owner-only, service_role, optimistic revision).
 * Stored attempts hold commands only; every view is replayed deterministically
 * against the exact chapter version it was played on.
 */
import type {CareerPositionKey} from '../career-guidance.ts';
import type {AuthoredChapter} from './narrative/types.ts';
import {versionResolver,type ChapterResolver} from './narrative/history.ts';
import {chapterFingerprint,replaySeason,type ReplayedChapter,type SeasonAttempt} from './narrative/season-runtime.ts';
import {createSeasonService,type SeasonRepository} from './narrative/season-service.ts';
import {POSITION_TREE_KEYS,positionArc} from './position-trees.ts';

/** Retired position-chapter versions (append-only). Empty: no version has reached a participant yet. */
export const RETIRED_POSITION_VERSIONS: readonly AuthoredChapter[] = Object.freeze([]);

export function positionVersionResolver(position: CareerPositionKey, retired: readonly AuthoredChapter[] = RETIRED_POSITION_VERSIONS): ChapterResolver {
  const arc = positionArc(position);
  return versionResolver(arc, retired.filter(ch => ch.seasonId === 'position-' + position));
}

/** Fingerprint manifest to freeze before a version is first approved. */
export function positionFingerprints(position: CareerPositionKey) {
  return positionArc(position).map(ch => ({key: ch.key, version: ch.contentVersion, fingerprint: chapterFingerprint(ch)}));
}

const ID = /^[a-zA-Z0-9_-]{1,100}$/;
/** Attempt ids are namespaced per position so an attempt can never be replayed against another tree. */
export function positionAttemptId(position: CareerPositionKey, nonce: string) {
  if (!POSITION_TREE_KEYS.includes(position) || !/^[a-zA-Z0-9]{6,40}$/.test(nonce)) throw new Error('INVALID_ATTEMPT_ID');
  const id = 'pt-' + position + '-' + nonce;
  if (!ID.test(id)) throw new Error('INVALID_ATTEMPT_ID');
  return id;
}
export function positionOfAttempt(attemptId: string): CareerPositionKey | null {
  const m = /^pt-([a-z0-9_]+)-[a-zA-Z0-9]{6,40}$/.exec(attemptId);
  return m && POSITION_TREE_KEYS.includes(m[1] as CareerPositionKey) ? m[1] as CareerPositionKey : null;
}

/**
 * Service bound to one position. `approvedArc` is injected by the release gate:
 * draft chapters are never playable (the season service enforces PLAYABLE).
 */
export function createPositionService(position: CareerPositionKey, repo: SeasonRepository, approvedArc: readonly AuthoredChapter[] = positionArc(position)) {
  if (approvedArc.some(ch => ch.seasonId !== 'position-' + position)) throw new Error('ARC_POSITION_MISMATCH');
  const service = createSeasonService(approvedArc, repo, 'es-MX', positionVersionResolver(position));
  const guard = (id: string) => { if (positionOfAttempt(id) !== position) throw new Error('ATTEMPT_NOT_FOUND'); };
  return {
    ...service,
    start: async (input: Parameters<typeof service.start>[0]) => { guard(input.attemptId); return service.start(input); },
    decide: async (id: string, actorId: string, expectedRevision: number, command: Parameters<typeof service.decide>[3]) => { guard(id); return service.decide(id, actorId, expectedRevision, command); },
  };
}

export function replayPosition(position: CareerPositionKey, attempt: SeasonAttempt, approvedArc: readonly AuthoredChapter[] = positionArc(position)) {
  if (positionOfAttempt(attempt.attemptId) !== position) throw new Error('ATTEMPT_POSITION_MISMATCH');
  return replaySeason(approvedArc, attempt, positionVersionResolver(position));
}

export type LedgerEntry = Readonly<{
  kind: 'immediate' | 'deferred' | 'recovered' | 'relationship';
  chapter: string; node: string; choice: string; sequence: number;
  detail: string; value?: number; month?: number;
}>;

/**
 * Consequence ledger reconstructed from immutable events. Each entry points to
 * the recorded decision that produced it — nothing is inferred by correlation.
 * Deferred entries are reported only for months already reached (no spoilers).
 */
export function consequenceLedger(played: readonly ReplayedChapter[], currentMonth: number) {
  const entries: LedgerEntry[] = [];
  for (const r of played) {
    for (const e of r.state.events) {
      const node = r.chapter.nodes.find(n => n.id === e.node), choice = node?.choices.find(c => c.id === e.choice);
      if (!choice) throw new Error('UNREPLAYABLE_EVENT');
      const base = {chapter: r.chapter.key, node: e.node, choice: e.choice, sequence: e.sequence};
      for (const [k, v] of Object.entries(choice.delta ?? {})) if (v) entries.push({...base, kind: 'immediate', detail: k, value: v});
      for (const h of choice.carry?.hooks ?? []) if (h.month <= currentMonth) entries.push({...base, kind: 'deferred', detail: h.id, month: h.month});
      for (const h of choice.carry?.resolveHooks ?? []) entries.push({...base, kind: 'recovered', detail: h});
      for (const f of choice.carry?.clearFlags ?? []) entries.push({...base, kind: 'recovered', detail: f});
      for (const [k, v] of Object.entries(choice.carry?.relations ?? {})) entries.push({...base, kind: 'relationship', detail: k, value: v});
    }
  }
  const world = played.at(-1)?.worldAfter;
  const pending = (world?.hooks ?? []).filter(h => h.month <= currentMonth).map(h => h.id).sort();
  const count = (k: LedgerEntry['kind']) => entries.filter(e => e.kind === k).length;
  return {entries, pendingVisible: pending, relations: {...(world?.relations ?? {})},
    totals: {immediate: count('immediate'), deferred: count('deferred'), recovered: count('recovered'), relationship: count('relationship')},
    basis: 'fictional_simulation' as const};
}
