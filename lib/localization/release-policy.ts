import type { Locale } from './shared';

// Languages released in the production selector. Editorial review of draft chapters remains separate.
export const RELEASED_LOCALES: readonly Locale[] = ['es', 'pt', 'fr'] as const;

export function isLocaleBeta(locale: Locale): boolean {
  return !RELEASED_LOCALES.includes(locale);
}
