/**
 * Prisma Evolution — currículo complementario, no sustitución.
 *
 * Conserva los 36 capítulos compartidos ya publicados con sus propios
 * intentos/eventos/versiones y agrega 36 capítulos especializados por puesto.
 * Dos mundos causales independientes: nunca se falsifican efectos cruzados
 * ni se reescriben decisiones históricas al seleccionar una profesión.
 */
import type {CareerPositionKey} from '../../career-guidance.ts';
import type {AuthoredChapter} from '../narrative/types.ts';
import {PRISMA_ARC} from '../narrative/arc.ts';
import {POSITION_TREE_KEYS} from '../position-trees.ts';
import {positionSeason} from './registry.ts';

export const TRANSVERSAL_CHAPTERS = 36;
export const SPECIALIST_CHAPTERS = 36;
export const COMPLEMENTARY_MONTHS = 12;
export const CHAPTERS_PER_TRACK_MONTH = 3;
export const CHAPTERS_PER_COMBINED_MONTH = 6;
export const COMBINED_POSITION_CHAPTERS = TRANSVERSAL_CHAPTERS + SPECIALIST_CHAPTERS;
export const COMBINED_UNIQUE_CHAPTERS = TRANSVERSAL_CHAPTERS + SPECIALIST_CHAPTERS * POSITION_TREE_KEYS.length;
export type ComplementaryTrack = 'transversal'|'specialist';

export type ComplementarySlot = Readonly<{
  month: number;
  /** 1–72 in the combined navigation only; existing keys/orders never change. */
  sequence: number;
  track: ComplementaryTrack;
  trackOrder: number;
  key: string;
  chapter: AuthoredChapter;
}>;

/**
 * Editorial/QA-only content manifest. The resulting chapters/titles include
 * future spoilers; never return this function directly from a learner route.
 */
export function complementaryPositionCurriculum(position: CareerPositionKey): readonly ComplementarySlot[] {
  if (PRISMA_ARC.length !== TRANSVERSAL_CHAPTERS ||
      PRISMA_ARC.some((ch,i) => ch.key !== 'pe-s' + String(Math.floor(i/3)+1).padStart(2,'0') + '-c' + (i%3+1)))
    throw new Error('TRANSVERSAL_CATALOG_CHANGED');
  const specialist = positionSeason(position);
  if (specialist.length !== SPECIALIST_CHAPTERS) throw new Error('SPECIALIST_CATALOG_CHANGED');
  const keys = new Set<string>();
  const result: ComplementarySlot[] = [];
  for (let month=1; month<=COMPLEMENTARY_MONTHS; month++) {
    for (const [track,arc] of [['transversal',PRISMA_ARC],['specialist',specialist]] as const) {
      for (let i=0;i<CHAPTERS_PER_TRACK_MONTH;i++) {
        const index=(month-1)*CHAPTERS_PER_TRACK_MONTH+i;
        const chapter=arc[index];
        if (!chapter || keys.has(chapter.key)) throw new Error('DUPLICATE_OR_MISSING_CHAPTER');
        keys.add(chapter.key);
        result.push(Object.freeze({
          month,
          sequence:result.length+1,
          track,
          trackOrder:index+1,
          key:chapter.key,
          chapter,
        }));
      }
    }
  }
  if (result.length !== COMBINED_POSITION_CHAPTERS) throw new Error('COMPLEMENTARY_CATALOG_INCOMPLETE');
  return Object.freeze(result);
}

/** Only counts and track status: no future titles or choices in this manifest. */
export function complementaryCatalogSummary() {
  const keys = new Set(PRISMA_ARC.map(ch=>ch.key));
  for (const position of POSITION_TREE_KEYS) {
    const slots=complementaryPositionCurriculum(position);
    if (slots.length!==COMBINED_POSITION_CHAPTERS) throw new Error('INVALID_COMBINED_POSITION');
    for (const slot of slots.filter(s=>s.track==='specialist')) {
      if (keys.has(slot.key)) throw new Error('DUPLICATE_GLOBAL_CHAPTER:'+slot.key);
      keys.add(slot.key);
    }
  }
  if (keys.size!==COMBINED_UNIQUE_CHAPTERS) throw new Error('INVALID_UNIQUE_CHAPTERS');
  return Object.freeze({
    positions:POSITION_TREE_KEYS.length,
    months:COMPLEMENTARY_MONTHS,
    transversalUnique:TRANSVERSAL_CHAPTERS,
    specialistUnique:SPECIALIST_CHAPTERS*POSITION_TREE_KEYS.length,
    totalUnique:keys.size,
    chaptersPerPosition:COMBINED_POSITION_CHAPTERS,
    monthlyChapters:CHAPTERS_PER_COMBINED_MONTH,
    editorialApproved:true,
    productionReleased:false,
  });
}
