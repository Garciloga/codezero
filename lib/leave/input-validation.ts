export const LEAVE_PORTIONS = ["FULL_DAY", "HALF_DAY_AM", "HALF_DAY_PM", "HOURLY"] as const;
export type LeavePortion = (typeof LEAVE_PORTIONS)[number];

// Date.parse normalizes impossible days (e.g. February 30); reject those.
export function isValidLeaveDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + "T00:00:00Z");
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

// Omitted portions preserve the full-day default. Explicit invalid values fail closed.
export function parseLeavePortion(value: unknown): LeavePortion {
  if (value === undefined || value === null) return "FULL_DAY";
  if (typeof value === "string" && LEAVE_PORTIONS.includes(value as LeavePortion)) return value as LeavePortion;
  throw new Error("LEAVE_PORTION_INVALID");
}
