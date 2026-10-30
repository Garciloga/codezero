/**
 * Locale resolution for season content. A translation overlay is served only
 * when its editorial status is playable; otherwise es-MX is shown, never a
 * half-reviewed translation.
 */
import type {EditorialStatus,Locale} from './types.ts';
import {EN_OVERLAY} from './translations/en.ts';

const SERVABLE: readonly EditorialStatus[] = ['approved','published'];

export function servedLocale(requested: string|undefined): Locale {
  return requested === 'en' && SERVABLE.includes(EN_OVERLAY.status) ? 'en' : 'es-MX';
}

export function chapterStrings(chapterKey: string, locale: Locale): Readonly<Record<string, string>>|undefined {
  return locale === 'en' ? EN_OVERLAY.chapters[chapterKey] : undefined;
}
