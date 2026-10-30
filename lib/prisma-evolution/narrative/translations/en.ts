import type {TranslationOverlay} from './types.ts';
import {EN_S01} from './en-s01.ts';
import {EN_S02_S03} from './en-s02-s03.ts';
import {EN_S04_S06} from './en-s04-s06.ts';
import {EN_S07_S09} from './en-s07-s09.ts';
import {EN_S10_S12} from './en-s10-s12.ts';

/** English overlay, approved by the product owner on 2026-10-30 (see editorial-approvals.ts). */
export const EN_OVERLAY: TranslationOverlay = Object.freeze({
  locale: 'en',
  status: 'published',
  chapters: {...EN_S01, ...EN_S02_S03, ...EN_S04_S06, ...EN_S07_S09, ...EN_S10_S12},
});
