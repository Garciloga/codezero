export type RecoveryPunch = {
  clientPunchId: string; type: string; recordedAtUtc: string; breakKind: string | null; breakCode: string | null;
  timezoneOffsetMinutes: number | null; ianaTimezone: string | null;
  geo: { lat: number; lng: number; accuracyMeters: number | null } | null;
};
export const MAX_RECOVERY_PUNCHES: number;
export const RECOVERY_WINDOW_DAYS: number;
export const RECOVERY_COMMENT_MIN: number;
export function sanitizeRecoveryPunches(input: unknown, nowMs?: number):
  | { ok: true; punches: RecoveryPunch[]; firstRecordedAt: string; lastRecordedAt: string; canonical: string }
  | { ok: false; error: string; index?: number };
export function validRecoveryDecision(decision: unknown, comment: unknown): string | null;
export function isAccessLossError(code: unknown): boolean;
