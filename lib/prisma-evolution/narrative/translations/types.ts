/**
 * Translation overlay for one locale. Keys per chapter:
 *   n.<node>            node title
 *   c.<node>.<choice>   choice label
 *   l.<node>.<choice>   lesson carried by that choice
 * Kept outside the authored chapters so translating never changes the approved
 * es-MX content or its fingerprint. Each overlay has its own editorial status.
 */
import type {EditorialStatus} from '../types.ts';

export type ChapterStrings = Readonly<Record<string, string>>;
export type TranslationOverlay = Readonly<{
  locale: 'en';
  status: EditorialStatus;
  chapters: Readonly<Record<string, ChapterStrings>>;
}>;
