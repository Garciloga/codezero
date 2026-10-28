/** Server-only registry of draft translation packs; not wired into presentation. */
import type {DetroidTranslationPack} from './types.ts';
import {CHAPTER_02_TRANSLATIONS} from './chapter-02.ts';
import {CHAPTER_03_TRANSLATIONS} from './chapter-03.ts';
import {CHAPTER_04_TRANSLATIONS} from './chapter-04.ts';
import {CHAPTER_05_TRANSLATIONS} from './chapter-05.ts';
import {CHAPTER_06_TRANSLATIONS} from './chapter-06.ts';
import {CHAPTER_07_TRANSLATIONS} from './chapter-07.ts';
import {CHAPTER_08_TRANSLATIONS} from './chapter-08.ts';
import {CHAPTER_09_TRANSLATIONS} from './chapter-09.ts';
import {CHAPTER_10_TRANSLATIONS} from './chapter-10.ts';
import {CHAPTER_11_TRANSLATIONS} from './chapter-11.ts';
import {CHAPTER_12_TRANSLATIONS} from './chapter-12.ts';
import {CHAPTER_13_TRANSLATIONS} from './chapter-13.ts';
import {CHAPTER_14_TRANSLATIONS} from './chapter-14.ts';
import {CHAPTER_15_TRANSLATIONS} from './chapter-15.ts';
import {CHAPTER_16_TRANSLATIONS} from './chapter-16.ts';
import {CHAPTER_17_TRANSLATIONS} from './chapter-17.ts';
import {CHAPTER_18_TRANSLATIONS} from './chapter-18.ts';
import {CHAPTER_19_TRANSLATIONS} from './chapter-19.ts';
import {CHAPTER_20_TRANSLATIONS} from './chapter-20.ts';
import {CHAPTER_21_TRANSLATIONS} from './chapter-21.ts';
import {CHAPTER_22_TRANSLATIONS} from './chapter-22.ts';
import {CHAPTER_23_TRANSLATIONS} from './chapter-23.ts';
import {CHAPTER_24_TRANSLATIONS} from './chapter-24.ts';

export const DETROID_DRAFT_TRANSLATIONS: readonly DetroidTranslationPack[] = [
  ...CHAPTER_02_TRANSLATIONS,...CHAPTER_03_TRANSLATIONS,...CHAPTER_04_TRANSLATIONS,
  ...CHAPTER_05_TRANSLATIONS,...CHAPTER_06_TRANSLATIONS,
  ...CHAPTER_07_TRANSLATIONS,
  ...CHAPTER_08_TRANSLATIONS,
  ...CHAPTER_09_TRANSLATIONS,
  ...CHAPTER_10_TRANSLATIONS,
  ...CHAPTER_11_TRANSLATIONS,
  ...CHAPTER_12_TRANSLATIONS,
  ...CHAPTER_13_TRANSLATIONS,
  ...CHAPTER_14_TRANSLATIONS,
  ...CHAPTER_15_TRANSLATIONS,
  ...CHAPTER_16_TRANSLATIONS,
  ...CHAPTER_17_TRANSLATIONS,
  ...CHAPTER_18_TRANSLATIONS,
  ...CHAPTER_19_TRANSLATIONS,
  ...CHAPTER_20_TRANSLATIONS,
  ...CHAPTER_21_TRANSLATIONS,
  ...CHAPTER_22_TRANSLATIONS,
  ...CHAPTER_23_TRANSLATIONS,
  ...CHAPTER_24_TRANSLATIONS,
];
