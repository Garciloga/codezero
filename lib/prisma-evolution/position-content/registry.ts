/**
 * Prisma Evolution 2.0 — unified editorial catalog (DRAFT / OFF).
 *
 * Aggregates the independently authored F1, F2 and F3 trajectories without
 * modifying their content or enabling any of it for public users.
 * The caller must enforce authentication, entitlements, tenant scope, RLS and
 * the approved/published editorial gate before playing any chapter.
 */
import type {CareerPositionKey} from '../../career-guidance.ts';
import type {AuthoredChapter} from '../narrative/types.ts';
import {POSITION_TREE_KEYS} from '../position-trees.ts';
import {F1_POSITIONS, f1SeasonArc, type F1Position} from './client-operations/index.ts';
import {F2_POSITIONS, f2Trajectory, type F2Position} from './commercial-leadership/index.ts';
import {F3_POSITIONS, f3Arc, type F3Position} from './technology-projects/index.ts';

export const POSITION_SEASON_CHAPTERS = 36;
export const POSITION_SEASON_MONTHS = 12;
export const POSITION_CHAPTERS_PER_MONTH = 3;
export const POSITION_CATALOG_STATUS = 'draft' as const;

export type PositionContentFamily = 'client-operations'|'commercial-leadership'|'technology-projects';
const f1 = new Set<string>(F1_POSITIONS);
const f2 = new Set<string>(F2_POSITIONS);
const f3 = new Set<string>(F3_POSITIONS);
const valid = new Set<string>(POSITION_TREE_KEYS);

export function positionContentFamily(position: CareerPositionKey): PositionContentFamily {
  if (!valid.has(position)) throw new Error('UNKNOWN_POSITION');
  if (f1.has(position)) return 'client-operations';
  if (f2.has(position)) return 'commercial-leadership';
  if (f3.has(position)) return 'technology-projects';
  throw new Error('POSITION_WITHOUT_CONTENT:' + position);
}

/** Complete authored trajectory, never an authorization or publication decision. */
export function positionSeason(position: CareerPositionKey): readonly AuthoredChapter[] {
  const family = positionContentFamily(position);
  const chapters = family === 'client-operations'
    ? f1SeasonArc(position as F1Position)
    : family === 'commercial-leadership'
      ? f2Trajectory(position as F2Position)
      : f3Arc(position as F3Position);
  if (chapters.length !== POSITION_SEASON_CHAPTERS) throw new Error('POSITION_INCOMPLETE:' + position);
  const seen = new Set<string>();
  chapters.forEach((chapter, index) => {
    if (chapter.order !== index + 1 ||
      chapter.seasonId !== 'position-' + position ||
      chapter.status !== POSITION_CATALOG_STATUS ||
      seen.has(chapter.key)) {
      throw new Error('INVALID_POSITION_CHAPTER:' + position + ':' + (index + 1));
    }
    seen.add(chapter.key);
  });
  return Object.freeze([...chapters]);
}

/**
 * Complete title listing is intentionally for trusted editorial/QA processes
 * only. Do not return this to a learner: future chapter titles are spoilers.
 */
export function positionEditorManifest() {
  const byPosition = POSITION_TREE_KEYS.map(position => {
    const chapters = positionSeason(position);
    return {
      position, family: positionContentFamily(position), status: POSITION_CATALOG_STATUS,
      chapters: chapters.map(ch => ({
        key: ch.key, order: ch.order,
        month: Math.ceil(ch.order / POSITION_CHAPTERS_PER_MONTH),
        title: ch.title['es-MX'], version: ch.contentVersion, status: ch.status,
      })),
    };
  });
  return {
    positions: byPosition.length,
    chapters: byPosition.reduce((n, row) => n + row.chapters.length, 0),
    monthsPerPosition: POSITION_SEASON_MONTHS, chaptersPerMonth: POSITION_CHAPTERS_PER_MONTH,
    status: POSITION_CATALOG_STATUS, byPosition,
  };
}
