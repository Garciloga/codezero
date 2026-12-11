export const LOCALES = ["es", "en", "pt", "fr"] as const;
export type Service360Locale = typeof LOCALES[number];

export const STATUS = ["open", "pending", "resolved", "closed"] as const;
export const PRIORITY = ["low", "normal", "high", "urgent"] as const;
export const STAFF_ROLE = ["supervisor", "agent", "viewer"] as const;

export function isOption<T extends string>(options: readonly T[], value: unknown): value is T {
  return options.some((option) => option === value);
}

export function isService360Id(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);
}

export const TICKET_CATEGORIES = ["incident", "request", "question", "complaint"] as const;
