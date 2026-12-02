export const LOCALES = ["es", "en", "pt", "fr"] as const;
export type Service360Locale = typeof LOCALES[number];

export const STATUS = ["open", "pending", "resolved", "closed"] as const;
export const PRIORITY = ["low", "normal", "high", "urgent"] as const;
export const STAFF_ROLE = ["supervisor", "agent", "viewer"] as const;

export function isOption<T extends string>(options: readonly T[], value: unknown): value is T {
  return options.some((option) => option === value);
}
