/** Server-only registry of draft translation packs; not wired into presentation. */
import type {DetroidTranslationPack} from './types.ts';
import {CHAPTER_02_TRANSLATIONS} from './chapter-02.ts';
import {CHAPTER_03_TRANSLATIONS} from './chapter-03.ts';
import {CHAPTER_04_TRANSLATIONS} from './chapter-04.ts';

export const DETROID_DRAFT_TRANSLATIONS: readonly DetroidTranslationPack[] = [
  ...CHAPTER_02_TRANSLATIONS,...CHAPTER_03_TRANSLATIONS,...CHAPTER_04_TRANSLATIONS,
];
