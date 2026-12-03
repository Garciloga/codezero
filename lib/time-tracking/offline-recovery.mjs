// Validation for the supervised recovery of offline punches. The output is evidence for HR,
// never a punch: only known fields survive and the canonical form is what gets hashed.
export const MAX_RECOVERY_PUNCHES = 200;
export const RECOVERY_WINDOW_DAYS = 62;
export const RECOVERY_COMMENT_MIN = 5;
const TYPES = new Set(["CLOCK_IN", "BREAK_START", "BREAK_END", "JOB_SWITCH", "CLOCK_OUT"]);
const BREAK_KINDS = new Set(["PAID_REST", "UNPAID_MEAL"]);
const ID = /^[A-Za-z0-9_.:-]{8,100}$/;
const CODE = /^[A-Za-z0-9_.-]{1,40}$/;
const ZONE = /^[A-Za-z0-9_+\-/]{1,64}$/;
const DAY = 86_400_000;

const finite = (value, min, max) => typeof value === "number" && Number.isFinite(value) && value >= min && value <= max;

function sanitizeGeo(geo) {
  if (geo == null) return null;
  if (typeof geo !== "object" || !finite(geo.lat, -90, 90) || !finite(geo.lng, -180, 180)) return undefined;
  const accuracy = geo.accuracyMeters == null ? null : finite(geo.accuracyMeters, 0, 100_000) ? Math.round(geo.accuracyMeters) : undefined;
  if (accuracy === undefined) return undefined;
  return { lat: Math.round(geo.lat * 1e6) / 1e6, lng: Math.round(geo.lng * 1e6) / 1e6, accuracyMeters: accuracy };
}

/**
 * @returns {{ok:true,punches:object[],firstRecordedAt:string,lastRecordedAt:string,canonical:string}
 *  | {ok:false,error:string,index?:number}}
 */
export function sanitizeRecoveryPunches(input, nowMs = Date.now()) {
  if (!Array.isArray(input) || input.length === 0) return { ok: false, error: "EMPTY_QUEUE" };
  if (input.length > MAX_RECOVERY_PUNCHES) return { ok: false, error: "TOO_MANY_PUNCHES" };
  const seen = new Set();
  const punches = [];
  for (let index = 0; index < input.length; index++) {
    const raw = input[index];
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { ok: false, error: "INVALID_PUNCH", index };
    if (typeof raw.clientPunchId !== "string" || !ID.test(raw.clientPunchId)) return { ok: false, error: "INVALID_PUNCH_ID", index };
    if (seen.has(raw.clientPunchId)) return { ok: false, error: "DUPLICATE_PUNCH_ID", index };
    seen.add(raw.clientPunchId);
    if (!TYPES.has(raw.type)) return { ok: false, error: "INVALID_TYPE", index };
    const at = typeof raw.recordedAtUtc === "string" ? Date.parse(raw.recordedAtUtc) : NaN;
    if (!Number.isFinite(at) || at > nowMs + 5 * 60_000 || nowMs - at > RECOVERY_WINDOW_DAYS * DAY)
      return { ok: false, error: "INVALID_RECORDED_AT", index };
    if (raw.type === "BREAK_START" && !BREAK_KINDS.has(raw.breakKind)) return { ok: false, error: "BREAK_KIND_REQUIRED", index };
    if (raw.breakKind != null && !BREAK_KINDS.has(raw.breakKind)) return { ok: false, error: "INVALID_BREAK_KIND", index };
    if (raw.breakCode != null && (typeof raw.breakCode !== "string" || !CODE.test(raw.breakCode))) return { ok: false, error: "INVALID_BREAK_CODE", index };
    if (raw.timezoneOffsetMinutes != null && !(Number.isInteger(raw.timezoneOffsetMinutes) && finite(raw.timezoneOffsetMinutes, -840, 840)))
      return { ok: false, error: "INVALID_OFFSET", index };
    if (raw.ianaTimezone != null && (typeof raw.ianaTimezone !== "string" || !ZONE.test(raw.ianaTimezone))) return { ok: false, error: "INVALID_TIMEZONE", index };
    const geo = sanitizeGeo(raw.geo);
    if (geo === undefined) return { ok: false, error: "INVALID_GEO", index };
    punches.push({
      clientPunchId: raw.clientPunchId,
      type: raw.type,
      recordedAtUtc: new Date(at).toISOString(),
      breakKind: raw.breakKind ?? null,
      breakCode: raw.breakCode ?? null,
      timezoneOffsetMinutes: raw.timezoneOffsetMinutes ?? null,
      ianaTimezone: raw.ianaTimezone ?? null,
      geo,
    });
  }
  // Presence tokens, device identifiers and any extra field are intentionally dropped.
  punches.sort((a, b) => a.recordedAtUtc.localeCompare(b.recordedAtUtc) || a.clientPunchId.localeCompare(b.clientPunchId));
  return {
    ok: true,
    punches,
    firstRecordedAt: punches[0].recordedAtUtc,
    lastRecordedAt: punches[punches.length - 1].recordedAtUtc,
    canonical: JSON.stringify(punches),
  };
}

export function validRecoveryDecision(decision, comment) {
  if (decision !== "RESOLVED" && decision !== "DISMISSED") return "INVALID_DECISION";
  if (typeof comment !== "string") return "COMMENT_REQUIRED";
  const length = comment.trim().length;
  if (length < RECOVERY_COMMENT_MIN || length > 1000) return "COMMENT_REQUIRED";
  return null;
}

/** Errors that mean the device can no longer sync normally and should offer supervised recovery. */
export const isAccessLossError = code => code === "MODULE_NOT_AVAILABLE" || code === "EMPLOYEE_INACTIVE";
