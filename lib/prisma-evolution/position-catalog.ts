/**
 * Prisma · editorial catalog toward 12 months × 3 chapters × 16 positions = 576 (Phase 6).
 *
 * Honest ledger: a slot is only counted at a status it has actually reached.
 *  - not_authored: no content exists.
 *  - structure:    template-based stage from position-trees.ts (role-profiled, not hand-written).
 *  - drafted:      hand-authored chapter that compiles and passes automated tests.
 *  - reviewed:     approved by a human editor (recorded in REVIEWS — none yet).
 *  - enabled:      approved/published status AND reviewed. Never inferred from code existence.
 */
import type {CareerPositionKey} from '../career-guidance.ts';
import type {AuthoredChapter} from './narrative/types.ts';
import {POSITION_TREE_KEYS} from './position-trees.ts';
import {AM_MONTH_01} from './longitudinal/account-manager-m01.ts';
import {AM_MONTH_02,AM_MONTH_03_PARTIAL} from './longitudinal/account-manager-m02-m03.ts';

export const MONTHS = 12, CHAPTERS_PER_MONTH = 3;
export const CHAPTERS_PER_POSITION = MONTHS * CHAPTERS_PER_MONTH;
export const EDITORIAL_TARGET = CHAPTERS_PER_POSITION * 16;
export type SlotStatus = 'not_authored'|'structure'|'drafted'|'reviewed'|'enabled';

/** Hand-authored longitudinal chapters, by position and month. */
export const LONGITUDINAL: Readonly<Partial<Record<CareerPositionKey, Readonly<Record<number, readonly AuthoredChapter[]>>>>> = Object.freeze({
  account_manager: {1: AM_MONTH_01, 2: AM_MONTH_02, 3: AM_MONTH_03_PARTIAL},
});
/** Human editorial approvals: chapter key → reviewer role + date. Append-only; empty until review happens. */
export const REVIEWS: Readonly<Record<string, Readonly<{reviewer: string; at: string}>>> = Object.freeze({});

/** The six template stages map to the closing chapter of months 2, 4, …, 12. */
const templateSlot = (month: number, chapter: number) => month % 2 === 0 && chapter === 3;

export function positionCatalog(position: CareerPositionKey) {
  if (!POSITION_TREE_KEYS.includes(position)) throw new Error('UNKNOWN_POSITION');
  const authored = LONGITUDINAL[position] ?? {};
  const slots = [];
  for (let month = 1; month <= MONTHS; month++) for (let chapter = 1; chapter <= CHAPTERS_PER_MONTH; chapter++) {
    const ch = authored[month]?.[chapter - 1];
    let status: SlotStatus = 'not_authored', key: string | null = null;
    if (ch) {
      key = ch.key;
      const reviewed = Object.hasOwn(REVIEWS, ch.key);
      status = reviewed && (ch.status === 'approved' || ch.status === 'published') ? 'enabled' : reviewed ? 'reviewed' : 'drafted';
    } else if (templateSlot(month, chapter)) { status = 'structure'; key = 'position-' + position + '-s' + month / 2; }
    slots.push({month, chapter, status, key});
  }
  return slots;
}

export function editorialCoverage() {
  const counts: Record<SlotStatus, number> = {not_authored: 0, structure: 0, drafted: 0, reviewed: 0, enabled: 0};
  const byPosition = POSITION_TREE_KEYS.map(position => {
    const slots = positionCatalog(position), c: Record<SlotStatus, number> = {not_authored: 0, structure: 0, drafted: 0, reviewed: 0, enabled: 0};
    for (const s of slots) { c[s.status]++; counts[s.status]++; }
    return {position, ...c};
  });
  return {target: EDITORIAL_TARGET, perPosition: CHAPTERS_PER_POSITION, counts, byPosition,
    handAuthoredPercent: Math.round((counts.drafted + counts.reviewed + counts.enabled) / EDITORIAL_TARGET * 1000) / 10};
}
