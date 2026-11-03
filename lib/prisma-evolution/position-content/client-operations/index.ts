/**
 * Prisma Evolution 2.0 · Frente 1 — Clientes y Operaciones (DRAFT, OFF).
 *
 * Extends the six base chapters of position-trees.ts (PR #432) with 30 authored
 * chapters per position, giving a 36-chapter, 12-month season (3 per month),
 * the length `yearReview` in season-runtime.ts already expects.
 * Base chapters are reused verbatim; nothing here is registered globally.
 */
import {positionArc} from '../../position-trees.ts';
import type {AuthoredChapter} from '../../narrative/types.ts';
import {buildChapter, flagId, hookId, monthOf, strainFlag, F1_CHAPTERS_PER_POSITION, F1_FIRST_ORDER, type ChapterSpec, type PositionProfile} from './builder.ts';
import {CUSTOMER_SUPPORT_CHAPTERS, CUSTOMER_SUPPORT_PROFILE} from './customer-support.ts';
import {ONBOARDING_CHAPTERS, ONBOARDING_PROFILE} from './onboarding.ts';
import {CUSTOMER_SUCCESS_CHAPTERS, CUSTOMER_SUCCESS_PROFILE} from './customer-success.ts';
import {ADMINISTRATIVE_ASSISTANT_CHAPTERS, ADMINISTRATIVE_ASSISTANT_PROFILE} from './administrative-assistant.ts';
import {EXECUTIVE_ASSISTANT_CHAPTERS, EXECUTIVE_ASSISTANT_PROFILE} from './executive-assistant.ts';

export const F1_POSITIONS = ['customer_support', 'onboarding', 'customer_success', 'administrative_assistant', 'executive_assistant'] as const;
export type F1Position = typeof F1_POSITIONS[number];
export const F1_SEASON_LENGTH = 36;

const CONTENT: Record<F1Position, Readonly<{profile: PositionProfile; chapters: readonly ChapterSpec[]}>> = {
  customer_support: {profile: CUSTOMER_SUPPORT_PROFILE, chapters: CUSTOMER_SUPPORT_CHAPTERS},
  onboarding: {profile: ONBOARDING_PROFILE, chapters: ONBOARDING_CHAPTERS},
  customer_success: {profile: CUSTOMER_SUCCESS_PROFILE, chapters: CUSTOMER_SUCCESS_CHAPTERS},
  administrative_assistant: {profile: ADMINISTRATIVE_ASSISTANT_PROFILE, chapters: ADMINISTRATIVE_ASSISTANT_CHAPTERS},
  executive_assistant: {profile: EXECUTIVE_ASSISTANT_PROFILE, chapters: EXECUTIVE_ASSISTANT_CHAPTERS},
};

function content(position: F1Position) {
  if (!Object.prototype.hasOwnProperty.call(CONTENT, position)) throw new Error('UNKNOWN_F1_POSITION');
  return CONTENT[position];
}
export function f1Profile(position: F1Position): PositionProfile { return content(position).profile; }
export function f1Specs(position: F1Position): readonly ChapterSpec[] { return content(position).chapters; }

/** The 30 new chapters (orders 7–36). Always DRAFT. */
export function f1Chapters(position: F1Position): readonly AuthoredChapter[] {
  const {profile, chapters} = content(position);
  if (chapters.length !== F1_CHAPTERS_PER_POSITION) throw new Error('F1_INCOMPLETE:' + position + ':' + chapters.length);
  return Object.freeze(chapters.map((spec, i) => buildChapter(profile, i, spec)));
}

/** Full 36-chapter season: six base chapters (unchanged) + 30 F1 chapters. */
export function f1SeasonArc(position: F1Position): readonly AuthoredChapter[] {
  return Object.freeze([...positionArc(position), ...f1Chapters(position)]);
}

export type CausalLink = Readonly<{flag: string; hook: string; plantedAt: number[]; consumedAt: number; distance: number; fromBaseArc: boolean}>;

/** Static, authored causal map: which earlier chapter's choice changes which later chapter. */
export function f1CausalLinks(position: F1Position): readonly CausalLink[] {
  const {profile, chapters} = content(position);
  const planted = new Map<string, number[]>();
  for (let s = 1; s <= 6; s++) planted.set(flagId(profile, 'debt_' + s), [s]);
  const links: CausalLink[] = [];
  chapters.forEach((spec, i) => {
    const order = F1_FIRST_ORDER + i;
    if (spec.legacy) {
      const flag = flagId(profile, spec.legacy.from), at = planted.get(flag) ?? [];
      links.push({flag, hook: hookId(profile, spec.legacy.from), plantedAt: at, consumedAt: order,
        distance: at.length ? order - Math.min(...at) : 0, fromBaseArc: /^debt_/.test(spec.legacy.from)});
    }
    for (const opt of [...spec.open, ...spec.conflict.options, ...spec.closeOut.options]) if (opt.plant) {
      const f = flagId(profile, opt.plant); planted.set(f, [...(planted.get(f) ?? []), order]);
    }
  });
  return links;
}

export function f1Manifest() {
  return F1_POSITIONS.map(position => {
    const {profile, chapters} = content(position);
    return {position, name: profile.label, indicators: [profile.metric, ...profile.indicators], setting: profile.setting,
      baseChapters: 6, newChapters: chapters.length, totalChapters: 6 + chapters.length,
      chapters: chapters.map((c, i) => ({order: F1_FIRST_ORDER + i, month: monthOf(F1_FIRST_ORDER + i), title: c.title, status: 'draft' as const})),
      causalLinks: f1CausalLinks(position).length, strainFlag: strainFlag(profile),
      basis: 'fictional_simulation' as const, notJobPerformance: true};
  });
}
