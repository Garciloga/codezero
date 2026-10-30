import type { Locale } from './shared';

// Languages released in the production selector; this is not a claim that every screen,
// unpublished course or user-authored item has undergone complete translation QA.
// The public English release merged in #336 must not keep its former beta badge.
export const RELEASED_LOCALES: readonly Locale[] = ['es', 'en', 'pt', 'fr'] as const;

export function isLocaleBeta(locale: Locale): boolean {
  return !RELEASED_LOCALES.includes(locale);
}
