import type { Locale } from './shared';

// Only locale bundles that have passed a release decision may appear
// without a beta indicator. Unpublished narrative drafts are tracked separately.
export const RELEASED_LOCALES: readonly Locale[] = ['es', 'fr'] as const;

export function isLocaleBeta(locale: Locale): boolean {
  return !RELEASED_LOCALES.includes(locale);
}
