/**
 * Validación de captura (online y lote offline-first).
 *
 * Detección de manipulación del reloj: el teléfono envía, por marca, `monotonicUptimeMs` (reloj monotónico
 * que el usuario no puede ajustar) y `deviceBootId`; y en el lote, `deviceUptimeAtSendMs`. Con eso el servidor
 * reconstruye la hora real de cada marca: serverNow − (uptimeAlEnviar − uptimeDeLaMarca). Si difiere de la hora
 * de pared reportada más que la tolerancia, la marca se acepta con bandera CLOCK_TAMPERING (o se rechaza si
 * además se adelanta al servidor). Si el dispositivo se reinició (bootId distinto) solo se puede comparar entre
 * marcas del mismo arranque.
 */
import { transition } from "./state-machine.ts";
import { validateRestPeriod } from "./proactive.ts";
import { MINUTE, toMs } from "./time.ts";
import type { AttendancePolicy, BreakKind, ExceptionType, Geofence, PunchType, ScheduledShift, SessionState, VerificationMode } from "./types.ts";
import { PUNCH_TYPES } from "./types.ts";

export type IncomingPunch = {
  clientPunchId: string; type: PunchType; recordedAtUtc: string; timezoneOffsetMinutes: number; ianaTimezone: string;
  breakKind?: BreakKind; breakCode?: string; projectId?: string | null; taskId?: string | null; costCenterId?: string | null; isBillable?: boolean;
  geo?: { lat: number; lng: number; accuracyMeters?: number } | null; wifiBssid?: string | null; presenceToken?:string|null;
  monotonicUptimeMs?: number | null; deviceBootId?: string | null; isMockLocation?: boolean; isJailbroken?: boolean;
  livenessScore?: number | null; biometricMatch?: boolean | null; biometricRef?: string | null;
  attestation?: { tookAllBreaks?: boolean; injuryOrIncident?: boolean; workedOffClock?: boolean; comment?: string } | null;
  deviceSignatureHash?: string | null;
};
export type BatchContext = {
  serverNowUtc: string; ipAddress: string | null; isOfflineSync: boolean;
  deviceUptimeAtSendMs: number | null; deviceBootIdAtSend: string | null;
  state: SessionState; lastClockOutUtc: string | null; openBreakStartUtc: string | null; openBreakCode: string | null;
  shift: ScheduledShift | null; policy: AttendancePolicy; geofences: Geofence[]; knownClientPunchIds: Set<string>;
};
export type PunchVerdict = { clientPunchId: string; status: "ACCEPTED" | "REJECTED" | "DUPLICATE"; code: string | null; flags: ExceptionType[]; stateAfter: SessionState; trueTimeEstimateUtc: string | null };

const ID = /^[A-Za-z0-9_-]{8,80}$/;
/** Validación estructural del payload. Devuelve código de error o null. */
export function validatePunchShape(p: unknown): string | null {
  if (!p || typeof p !== "object") return "INVALID_PUNCH";
  const x = p as Record<string, unknown>;
  if (typeof x.clientPunchId !== "string" || !ID.test(x.clientPunchId)) return "INVALID_CLIENT_PUNCH_ID";
  if (!PUNCH_TYPES.includes(x.type as PunchType)) return "INVALID_TYPE";
  if (typeof x.recordedAtUtc !== "string" || !Number.isFinite(Date.parse(x.recordedAtUtc)) || !/Z|[+-]\d\d:\d\d$/.test(x.recordedAtUtc)) return "INVALID_RECORDED_AT";
  if (!Number.isInteger(x.timezoneOffsetMinutes) || Math.abs(x.timezoneOffsetMinutes as number) > 840) return "INVALID_TZ_OFFSET";
  if (typeof x.ianaTimezone !== "string" || x.ianaTimezone.length > 64) return "INVALID_TIMEZONE";
  if (x.type === "BREAK_START" && x.breakKind !== "PAID_REST" && x.breakKind !== "UNPAID_MEAL") return "BREAK_KIND_REQUIRED";
  if(x.presenceToken!=null&&(typeof x.presenceToken!=="string"||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x.presenceToken)))return "INVALID_PRESENCE_TOKEN";
  if (x.geo != null) { const g = x.geo as Record<string, unknown>; if (typeof g.lat !== "number" || typeof g.lng !== "number" || Math.abs(g.lat) > 90 || Math.abs(g.lng) > 180 || (g.accuracyMeters != null && (typeof g.accuracyMeters !== "number" || g.accuracyMeters < 0))) return "INVALID_GEO"; }
  if (x.monotonicUptimeMs != null && (!Number.isSafeInteger(x.monotonicUptimeMs) || (x.monotonicUptimeMs as number) < 0)) return "INVALID_MONOTONIC";
  if (x.livenessScore != null && (typeof x.livenessScore !== "number" || x.livenessScore < 0 || x.livenessScore > 1)) return "INVALID_LIVENESS";
  if (x.attestation != null && (typeof x.attestation !== "object" || (typeof (x.attestation as { comment?: unknown }).comment === "string" && ((x.attestation as { comment: string }).comment.length > 2000)))) return "INVALID_ATTESTATION";
  for (const k of ["projectId", "taskId", "costCenterId"]) if (x[k] != null && (typeof x[k] !== "string" || !/^[0-9a-f-]{36}$/i.test(x[k] as string))) return `INVALID_${k.toUpperCase()}`;
  return null;
}

// ---------------- Geocercas, Wi-Fi e IP ----------------
const R = 6_371_000;
export function haversineMeters(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
/** Ray casting sobre anillo GeoJSON [lng,lat]. */
export function pointInPolygon(pt: { lat: number; lng: number }, ring: [number, number][]) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > pt.lat) !== (yj > pt.lat) && pt.lng < ((xj - xi) * (pt.lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
/** Dentro si el círculo de incertidumbre toca la geocerca (no se penaliza la imprecisión del GPS dentro del margen). */
export function insideGeofence(pt: { lat: number; lng: number; accuracyMeters?: number }, f: Geofence) {
  if (f.kind === "CIRCLE") return haversineMeters(pt, f.center) <= f.radiusMeters + Math.min(pt.accuracyMeters ?? 0, 50);
  return pointInPolygon(pt, f.polygon);
}
function ipv4ToInt(ip: string) { const p = ip.split("."); if (p.length !== 4 || p.some(x => !/^\d{1,3}$/.test(x) || Number(x) > 255)) return null; return p.reduce((a, x) => (a << 8) + Number(x), 0) >>> 0; }
export function ipInCidr(ip: string, cidr: string) {
  const [base, bitsS] = cidr.split("/");
  const a = ipv4ToInt(ip), b = ipv4ToInt(base);
  if (a === null || b === null) return ip.toLowerCase() === base.toLowerCase(); // IPv6: coincidencia exacta
  const bits = bitsS === undefined ? 32 : Number(bitsS);
  if (!Number.isInteger(bits) || bits < 0 || bits > 32) return false;
  const mask = bits === 0 ? 0 : (~0 << (32 - bits)) >>> 0;
  return (a & mask) === (b & mask);
}
const normBssid = (s: string) => s.toLowerCase().replace(/-/g, ":");

type Check = { reject: string | null; flags: ExceptionType[] };
function apply(mode: VerificationMode, failed: boolean, code: string, flag: ExceptionType, c: Check) {
  if (!failed || mode === "DISABLED") return;
  if (mode === "REQUIRED_STRICT_BLOCK") c.reject ??= code; else if (!c.flags.includes(flag)) c.flags.push(flag);
}
export function verifyPunch(p: IncomingPunch, ctx: Pick<BatchContext, "policy" | "geofences" | "ipAddress" | "isOfflineSync">): Check {
  const v = ctx.policy.verification, c: Check = { reject: null, flags: [] };
  if (p.isMockLocation) { if (v.blockMockLocations) c.reject ??= "MOCK_LOCATION_BLOCKED"; else c.flags.push("MOCK_LOCATION"); }
  if (p.isJailbroken && v.blockJailbroken) c.reject ??= "COMPROMISED_DEVICE";
  if (ctx.geofences.length) {
    const g = p.geo;
    const badAccuracy = !!g && (g.accuracyMeters ?? 0) > v.maxGpsAccuracyMeters;
    const outside = !g || badAccuracy || !ctx.geofences.some(f => insideGeofence(g, f));
    apply(v.gps, outside, !g ? "GPS_REQUIRED" : badAccuracy ? "GPS_ACCURACY_TOO_LOW" : "OUTSIDE_GEOFENCE", "OUTSIDE_GEOFENCE", c);
    const bssids = ctx.geofences.flatMap(f => f.wifiBssids ?? []).map(normBssid);
    if (bssids.length) apply(v.wifi, !p.wifiBssid || !bssids.includes(normBssid(p.wifiBssid)), "WIFI_NOT_AUTHORIZED", "OUTSIDE_GEOFENCE", c);
    const cidrs = ctx.geofences.flatMap(f => f.ipCidrs ?? []);
    // En sincronización offline la IP del envío no es la de la marca: no se evalúa.
    if (cidrs.length && !ctx.isOfflineSync) apply(v.ip, !ctx.ipAddress || !cidrs.some(x => ipInCidr(ctx.ipAddress as string, x)), "IP_NOT_AUTHORIZED", "OUTSIDE_GEOFENCE", c);
  }
  const bioFail = p.livenessScore == null || p.livenessScore < v.livenessScoreThreshold || p.biometricMatch !== true;
  if (p.type === "CLOCK_IN" || p.type === "CLOCK_OUT") apply(v.biometric, bioFail, "BIOMETRIC_MISMATCH", "BIOMETRIC_MISMATCH", c);
  return c;
}

// ---------------- Lote ----------------
export function validatePunchBatch(punches: IncomingPunch[], ctx: BatchContext): { verdicts: PunchVerdict[]; finalState: SessionState } {
  const server = toMs(ctx.serverNowUtc), p = ctx.policy, tol = p.verification.clockSkewToleranceSeconds * 1000;
  const ordered = [...punches].sort((a, b) => toMs(a.recordedAtUtc) - toMs(b.recordedAtUtc) || (a.monotonicUptimeMs ?? 0) - (b.monotonicUptimeMs ?? 0));
  let state = ctx.state, lastOut = ctx.lastClockOutUtc;
  let breakStart = ctx.openBreakStartUtc ? toMs(ctx.openBreakStartUtc) : null, breakCode = ctx.openBreakCode;
  const seen = new Set(ctx.knownClientPunchIds);
  const verdicts: PunchVerdict[] = [];
  let prevSameBoot: { wall: number; mono: number; boot: string } | null = null;
  for (const x of ordered) {
    const flags: ExceptionType[] = [];
    const wall = toMs(x.recordedAtUtc);
    const reject = (code: string) => verdicts.push({ clientPunchId: x.clientPunchId, status: "REJECTED", code, flags, stateAfter: state, trueTimeEstimateUtc: null });
    if (seen.has(x.clientPunchId)) { verdicts.push({ clientPunchId: x.clientPunchId, status: "DUPLICATE", code: null, flags, stateAfter: state, trueTimeEstimateUtc: null }); continue; }
    seen.add(x.clientPunchId);
    // --- reloj ---
    let trueTime: number | null = null;
    if (x.monotonicUptimeMs != null && ctx.deviceUptimeAtSendMs != null && x.deviceBootId && x.deviceBootId === ctx.deviceBootIdAtSend)
      trueTime = server - (ctx.deviceUptimeAtSendMs - x.monotonicUptimeMs);
    if (trueTime !== null && Math.abs(trueTime - wall) > tol) flags.push("CLOCK_TAMPERING");
    if (prevSameBoot && x.monotonicUptimeMs != null && x.deviceBootId === prevSameBoot.boot && Math.abs((wall - prevSameBoot.wall) - (x.monotonicUptimeMs - prevSameBoot.mono)) > tol && !flags.includes("CLOCK_TAMPERING")) flags.push("CLOCK_TAMPERING");
    if (!ctx.isOfflineSync && trueTime === null && Math.abs(server - wall) > tol) flags.push("CLOCK_TAMPERING");
    if (x.monotonicUptimeMs != null && x.deviceBootId) prevSameBoot = { wall, mono: x.monotonicUptimeMs, boot: x.deviceBootId };
    if (wall > server + tol) { reject("DEVICE_CLOCK_AHEAD"); continue; }
    if (server - wall > p.verification.maxOfflineAgeHours * 60 * MINUTE) { reject("OFFLINE_PUNCH_TOO_OLD"); continue; }
    // --- máquina de estados ---
    const t = transition(state, x.type, x.breakKind);
    if (!t.ok) { reject(t.code); continue; }
    // --- reglas de política ---
    if (x.type === "CLOCK_IN") {
      if (ctx.shift && p.punchWindow.earlyClockInAction === "BLOCK" && wall < toMs(ctx.shift.startUtc) - p.punchWindow.earlyClockInLimitMins * MINUTE) { reject("CLOCK_IN_TOO_EARLY"); continue; }
      const rp = validateRestPeriod(lastOut, x.recordedAtUtc, p.restPeriod);
      if (!rp.ok && rp.blocking) { reject("REST_PERIOD_NOT_MET"); continue; }
      if (!rp.ok) flags.push("REST_PERIOD_VIOLATION_BETWEEN_SHIFTS");
    }
    if (x.type === "BREAK_END" && breakStart !== null) {
      const rule = p.breakMeal.types.find(b => b.code === breakCode) ?? p.breakMeal.types.find(b => b.kind === (state === "ON_MEAL" ? "UNPAID_MEAL" : "PAID_REST"));
      if (rule?.lockoutEarlyReturn && wall < breakStart + rule.minMinutes * MINUTE) { reject("BREAK_LOCKOUT_ACTIVE"); continue; }
    }
    const v = verifyPunch(x, ctx);
    if (v.reject) { flags.push(...v.flags); reject(v.reject); continue; }
    flags.push(...v.flags);
    // --- aceptar ---
    state = t.next;
    if (x.type === "BREAK_START") { breakStart = wall; breakCode = x.breakCode ?? null; }
    if (x.type === "BREAK_END" || x.type === "CLOCK_OUT") { breakStart = null; breakCode = null; }
    if (x.type === "CLOCK_OUT") lastOut = x.recordedAtUtc;
    verdicts.push({ clientPunchId: x.clientPunchId, status: "ACCEPTED", code: null, flags, stateAfter: state, trueTimeEstimateUtc: trueTime === null ? null : new Date(trueTime).toISOString() });
  }
  return { verdicts, finalState: state };
}

/** Serialización canónica (claves ordenadas) para el hash de integridad del payload. */
export function canonicalPunchPayload(p: IncomingPunch) {
  const { deviceSignatureHash: _omit, ...rest } = p;
  const sort = (v: unknown): unknown => Array.isArray(v) ? v.map(sort) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v as Record<string, unknown>).filter(([, x]) => x !== undefined).sort(([a], [b]) => a.localeCompare(b)).map(([k, x]) => [k, sort(x)])) : v;
  return JSON.stringify(sort(rest));
}
