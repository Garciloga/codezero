// Stable error codes raised by the database (exception text prefix) and the authz server.
export const TALENT_ERRORS = [
  "TALENT_FORBIDDEN", "TALENT_NOT_FOUND", "TALENT_DISABLED", "TALENT_VERSION_CONFLICT", "TALENT_IDEMPOTENCY_CONFLICT",
  "TALENT_INVALID_TRANSITION", "TALENT_INVALID_INITIAL_STAGE", "TALENT_HIRE_REQUIRES_ACCEPTED_OFFER",
  "TALENT_IMMUTABLE_OWNERSHIP", "TALENT_PREFLIGHT", "TALENT_INVALID_INPUT",
] as const;
export type TalentErrorCode = (typeof TALENT_ERRORS)[number];

export class TalentError extends Error {
  readonly code: TalentErrorCode;
  constructor(code: TalentErrorCode, message?: string) {
    super(message ?? code);
    this.code = code;
    this.name = "TalentError";
  }
}

const DB_UNIQUE_TO_CODE: Record<string, TalentErrorCode> = {
  talent_applications_one_active_idx: "TALENT_IDEMPOTENCY_CONFLICT",
  talent_offers_one_accepted_idx: "TALENT_VERSION_CONFLICT",
};

/** Map a Postgres/PostgREST error message to a stable code (never leak raw SQL to clients). */
export function talentErrorFromDb(message: string | null | undefined): TalentErrorCode {
  const text = String(message ?? "");
  const direct = TALENT_ERRORS.find((code) => text.includes(code));
  if (direct) return direct;
  for (const [index, code] of Object.entries(DB_UNIQUE_TO_CODE)) if (text.includes(index)) return code;
  if (/row-level security|permission denied/i.test(text)) return "TALENT_FORBIDDEN";
  if (/foreign key/i.test(text)) return "TALENT_NOT_FOUND";
  return "TALENT_INVALID_INPUT";
}
