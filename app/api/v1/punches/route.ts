import { canonicalPunchPayload, validatePunchBatch, validatePunchShape, type IncomingPunch } from "../../../../lib/time-tracking/capture";
import {blockedPresence,checkPresence,exitForReview,recordPresence,type PresenceResult} from "../../../../lib/time-tracking/presence-shield";
import {decideClockInSite,effectivePresencePolicy} from "../../../../lib/time-tracking/multisite-presence";
import { audit, calculateAndPersist, findShift, isUuid, json, loadEmployeeContext, periodFor, readJson, rowToPunch, sessionProjection, sha256, ttActor } from "../../../../lib/time-tracking/server";
import { localParts } from "../../../../lib/time-tracking/time";
import { isClockInBlocked } from "../../../../lib/leave/server";
import { canAccessEmployeeAttendance } from "../../../../lib/time-tracking/employee-attendance-access";
import {readEmploymentGuard} from "../../../../lib/hr/employment-window-server";
import {periodEditBlocker} from "../../../../lib/time-tracking/period-lock";
import { MAX_PUNCH_BATCH } from "../../../../lib/time-tracking/web-punch-queue";
import type { SessionState } from "../../../../lib/time-tracking/types";
import { PUNCH_LOCK_SECONDS, PUNCH_LOCK_WAITS_MS, sessionsToRepair } from "../../../../lib/time-tracking/punch-batch-recovery.mjs";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * POST /api/v1/punches — registra una o varias marcas (lote offline-first).
 * Body: { organizationId, employeeId?, expectedEmployeeId?, isOfflineSync, deviceId?, deviceBootId?, deviceUptimeAtSendMs?, punches: IncomingPunch[] }
 * - employeeId solo lo puede indicar un supervisor (modo kiosco); por defecto se usa el empleado del usuario.
 * - kiosk: { employeeNumber, pin } identifica a la persona en el quiosco de un responsable (incluye fichas sin cuenta).
 * - Idempotente por clientPunchId: reenviar el mismo lote devuelve DUPLICATE para lo ya registrado.
 * - Las marcas rechazadas también se guardan (append-only) con su código para auditoría antifraude.
 * Respuesta 200: { state, sessionId, results: [{ clientPunchId, status, code, flags }], calculation? }
 */
export async function POST(req: Request) {
  const body = await readJson(req, 200_000);
  if (!body) return json({ error: "INVALID_JSON_OR_TOO_LARGE" }, 413);
  const a = await ttActor(req, body.organizationId, { mutating: true, need: "member", rate: ["tt-punch", 120] });
  if ("error" in a) return a.error;
  // In a reused browser a stale tab must not submit another employee's local queue.
  if (body.expectedEmployeeId !== undefined && body.expectedEmployeeId !== a.employeeId) {
    return json({ error: "PUNCH_ACCOUNT_CHANGED" }, 409);
  }
  // Quiosco con identificación individual: la persona escribe su número y su PIN en el
  // dispositivo de un responsable. Sirve también para fichas sin cuenta (personal sin correo).
  let kioskIdentified = false;
  if (body.kiosk !== undefined) {
    const k = body.kiosk as { employeeNumber?: unknown; pin?: unknown } | null;
    if (!a.isManager) return json({ error: "FORBIDDEN" }, 403);
    if (!k || typeof k.employeeNumber !== "string" || k.employeeNumber.length > 40 || typeof k.pin !== "string" || !/^\d{6}$/.test(k.pin))
      return json({ error: "KIOSK_PIN_INVALID" }, 401);
    const { data: verified, error: verifyError } = await a.admin.rpc("tt_verify_kiosk_pin", { p_org: a.org, p_operator: a.userId, p_employee_number: k.employeeNumber, p_pin: k.pin });
    if (verifyError) return json({ error: "KIOSK_UNAVAILABLE" }, 503);
    const v = verified as { ok: boolean; reason?: string; employeeId?: string };
    if (!v?.ok || !v.employeeId) return json({ error: v?.reason ?? "KIOSK_PIN_INVALID" }, v?.reason === "FORBIDDEN" ? 403 : 401);
    body.employeeId = v.employeeId;
    kioskIdentified = true;
  }
  const kiosk = body.employeeId !== undefined && body.employeeId !== a.employeeId;
  if (kiosk && !kioskIdentified && (!isUuid(body.employeeId) || !(await canAccessEmployeeAttendance(a, body.employeeId)))) return json({ error: "FORBIDDEN" }, 403);
  const employeeId = (kiosk ? body.employeeId : a.employeeId) as string | null;
  if (!employeeId) return json({ error: "NOT_AN_EMPLOYEE" }, 403);
  if (!Array.isArray(body.punches) || body.punches.length === 0 || body.punches.length > MAX_PUNCH_BATCH) return json({ error: "INVALID_BATCH", max: MAX_PUNCH_BATCH }, 400);
  for (const [i, p] of body.punches.entries()) { const code = validatePunchShape(p); if (code) return json({ error: code, index: i }, 400); }
  const punches = body.punches as IncomingPunch[];
  // Bloque 9: un solo lote a la vez por persona. Dos dispositivos no validan contra el mismo estado viejo.
  const lease = crypto.randomUUID();
  let locked = false;
  for (const wait of [0, ...PUNCH_LOCK_WAITS_MS]) {
    if (wait) await new Promise(r => setTimeout(r, wait));
    const { data: got, error: lockError } = await a.admin.rpc("tt_acquire_punch_lock", { p_org: a.org, p_employee: employeeId, p_lease: lease, p_seconds: PUNCH_LOCK_SECONDS });
    if (lockError) return json({ error: "PUNCH_LOCK_UNAVAILABLE" }, 503);
    if (got === true) { locked = true; break; }
  }
  if (!locked) return json({ error: "PUNCH_BATCH_BUSY", retryAfterSeconds: 5 }, 409);
  try {
  const isOffline = body.isOfflineSync === true;
  const uptime = Number.isSafeInteger(body.deviceUptimeAtSendMs) ? (body.deviceUptimeAtSendMs as number) : null;
  const bootId = typeof body.deviceBootId === "string" && body.deviceBootId.length <= 80 ? body.deviceBootId : null;
  const deviceId = typeof body.deviceId === "string" && body.deviceId.length <= 120 ? body.deviceId : null;
  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || null;
  const admin = a.admin, now = new Date().toISOString();

  const ctx = await loadEmployeeContext(admin, a.org, employeeId, now.slice(0, 10)).catch((e: Error) => { if (e.message.startsWith("POLICY_INVALID")) return "POLICY_INVALID" as const; throw e; });
  if (ctx === "POLICY_INVALID") return json({ error: "POLICY_INVALID" }, 409);
  if (!ctx) return json({ error: "EMPLOYEE_INACTIVE" }, 409);

  // Presence Shield runs BEFORE opening or closing a working session; QR and GPS must agree.
  // Offline marks remain time records but are explicitly NOT verified attendance.
  const presenceProofs=new Map<string,PresenceResult>();
  try{
    const {data:existingRaw,error:existingError}=await admin.from("tt_time_punches_raw")
      .select("client_punch_id").eq("organization_id",a.org).eq("employee_id",employeeId)
      .in("client_punch_id",punches.map(p=>p.clientPunchId));
    if(existingError)throw new Error("PRESENCE_IDEMPOTENCY_UNAVAILABLE");
    const existingIds=new Set((existingRaw??[]).map(r=>r.client_punch_id));
    // Multi-site policy (employee > department > company). Without one, the home branch rules as before.
    const sitePolicy=punches.some(p=>(p.type==="CLOCK_IN"||p.type==="CLOCK_OUT")&&!existingIds.has(p.clientPunchId))
      ?await effectivePresencePolicy(admin,a.org,employeeId):null;
    for(const p of punches){
      if((p.type!=="CLOCK_IN"&&p.type!=="CLOCK_OUT")||existingIds.has(p.clientPunchId))continue;
      const site=await decideClockInSite(admin,{organizationId:a.org,employee:ctx.employee,token:p.presenceToken,policy:sitePolicy});
      if(site.kind==="NOT_REQUIRED")continue;
      // An exit is never refused: the worker would be left with an open shift. It is kept for review instead.
      const isExit=p.type==="CLOCK_OUT";
      if(site.kind==="BLOCKED"&&!isExit)return json({error:site.reason,clientPunchId:p.clientPunchId},409);
      const checked=site.kind==="BLOCKED"?blockedPresence(site.reason,ctx.employee.branch_id??sitePolicy?.authorizedBranchIds[0]??null):await checkPresence(admin,{
        organizationId:a.org,employeeId,branchId:site.kind==="VERIFY"?site.branchId:ctx.employee.branch_id,
        token:p.presenceToken,geo:p.geo??null,isOfflineSync:isOffline,isMockLocation:p.isMockLocation===true,
        recordedAtUtc:p.recordedAtUtc,serverNowUtc:now
      });
      const proof=isExit?exitForReview(checked):checked;
      // A required site whose Presence Shield was switched off meanwhile must not silently pass.
      if(!proof.enabled){if(site.kind==="VERIFY"&&!isExit)return json({error:"BRANCH_PRESENCE_NOT_CONFIGURED",clientPunchId:p.clientPunchId},409);continue;}
      const recorded=await recordPresence(admin,{
        organizationId:a.org,employeeId,clientPunchId:p.clientPunchId,
        recordedAtUtc:p.recordedAtUtc,proof
      });
      presenceProofs.set(p.clientPunchId,recorded);
      if(recorded.result==="BLOCKED")
        return json({error:recorded.reason,clientPunchId:p.clientPunchId},409);
    }
  }catch(e){return e instanceof Error&&e.message==="PRESENCE_QR_REPLAYED"
    ?json({error:"PRESENCE_QR_REPLAYED"},409):json({error:"PRESENCE_VERIFICATION_UNAVAILABLE"},503);}


  // Batch offline: validate EACH original local date against the actual contract
  // and against any locked / supervisor-approved attendance period.
  // Do this before the first append-only punch is inserted.
  try{
    const employment=await readEmploymentGuard(admin,a.org,ctx.employee);
    const days=new Set<string>();
    for(const punch of punches){
      const stamp=Date.parse(punch.recordedAtUtc);
      if(!Number.isFinite(stamp))return json({error:"INVALID_PUNCH_TIME"},400);
      const day=localParts(stamp,ctx.timezone).date;
      if(!employment.covers(day))
        return json({error:"PUNCH_OUTSIDE_EMPLOYMENT_CONTRACT",clientPunchId:punch.clientPunchId},409);
      days.add(day);
    }
    for(const day of days){
      const blocker=await periodEditBlocker(admin,a.org,employeeId,day,ctx.employee.branch_id);
      if(blocker)return json({error:blocker},409);
    }
  }catch{return json({error:"EMPLOYMENT_PERIOD_GUARD_UNAVAILABLE"},503);}

  // Enforce approved statutory/medical leave BEFORE any new working session is created.
  // The database additionally gates tt_work_sessions for concurrent approval races.
  try {
    for (const p of punches) if (p.type === "CLOCK_IN" && await isClockInBlocked(a, employeeId, isOffline ? p.recordedAtUtc : now, ctx.timezone)) {
      return json({ error: "CLOCK_IN_BLOCKED_BY_APPROVED_LEAVE", clientPunchId: p.clientPunchId }, 409);
    }
  } catch {
    return json({ error: "LEAVE_CLOCK_IN_GUARD_UNAVAILABLE" }, 503);
  }

  // Estado actual: sesión abierta (si existe) y última salida.
  const { data: open } = await admin.from("tt_work_sessions").select("id,scheduled_shift_id,period_id,state,current_segment_start_utc,current_break_code").eq("organization_id", a.org).eq("employee_id", employeeId).in("state", ["WORKING", "ON_BREAK", "ON_MEAL"]).maybeSingle();
  const { data: lastClosed } = await admin.from("tt_work_sessions").select("clock_out_utc").eq("organization_id", a.org).eq("employee_id", employeeId).not("clock_out_utc", "is", null).order("clock_out_utc", { ascending: false }).limit(1);
  const { data: known } = await admin.from("tt_time_punches_raw").select("client_punch_id").eq("organization_id", a.org).eq("employee_id", employeeId).in("client_punch_id", punches.map(p => p.clientPunchId));
  const firstAt = punches.map(p => p.recordedAtUtc).sort()[0];
  const shift = await findShift(admin, employeeId, firstAt, ctx.policy.punchWindow.earlyClockInLimitMins);
  // A delayed offline mark is provisional, never a verified presence. Keep
  // working time intact even where the normal geofence mode is strict.
  const provisional=[...presenceProofs.values()].some(p=>p.result==="PROVISIONAL");
  const capturePolicy=provisional
    ? {...ctx.policy,verification:{...ctx.policy.verification,
        gps:"SOFT_WARN_AND_FLAG" as const,wifi:"SOFT_WARN_AND_FLAG" as const,ip:"SOFT_WARN_AND_FLAG" as const}}
    : ctx.policy;
  const { verdicts, finalState } = validatePunchBatch(punches, {
    serverNowUtc: now, ipAddress: ip, isOfflineSync: isOffline, deviceUptimeAtSendMs: uptime, deviceBootIdAtSend: bootId,
    state: (open?.state ?? "OUT_OF_SHIFT") as SessionState, lastClockOutUtc: lastClosed?.[0]?.clock_out_utc ?? null,
    openBreakStartUtc: open && open.state !== "WORKING" ? open.current_segment_start_utc : null, openBreakCode: open?.current_break_code ?? null,
    shift, policy: capturePolicy, geofences: ctx.geofences, knownClientPunchIds: new Set((known ?? []).map(k => k.client_punch_id)),
  });

  const byId = new Map(punches.map(p => [p.clientPunchId, p]));
  let sessionId: string | null = open?.id ?? null;
  const touched = new Set<string>();
  const closed: string[] = [];
  for (const v of verdicts) {
    if (v.status === "DUPLICATE") continue;
    const p = byId.get(v.clientPunchId)!;
    const sigHash = sha256(canonicalPunchPayload(p));
    const row = {
      organization_id: a.org, employee_id: employeeId, work_session_id: v.status === "ACCEPTED" ? sessionId : open?.id ?? null, client_punch_id: p.clientPunchId,
      punch_type: p.type, break_kind: p.breakKind ?? null, break_code: p.breakCode ?? null, recorded_at_utc: p.recordedAtUtc, true_time_estimate_utc: v.trueTimeEstimateUtc,
      timezone_offset_minutes: p.timezoneOffsetMinutes, iana_timezone: p.ianaTimezone, latitude: p.geo?.lat ?? null, longitude: p.geo?.lng ?? null, accuracy_meters: p.geo?.accuracyMeters ?? null,
      wifi_bssid: p.wifiBssid && /^([0-9a-f]{2}[:-]){5}[0-9a-f]{2}$/i.test(p.wifiBssid) ? p.wifiBssid : null, ip_address: isOffline ? null : ip,
      is_offline_sync: isOffline, monotonic_uptime_ms: p.monotonicUptimeMs ?? null, device_boot_id: p.deviceBootId ?? null, device_id: deviceId,
      device_signature_hash: p.deviceSignatureHash && /^[0-9a-f]{64}$/.test(p.deviceSignatureHash) ? p.deviceSignatureHash : null, payload_sha256: sigHash,
      signature_matches: p.deviceSignatureHash ? p.deviceSignatureHash === sigHash : null,
      is_mock_location: p.isMockLocation === true, is_jailbroken: p.isJailbroken === true, biometric_ref: typeof p.biometricRef === "string" ? p.biometricRef.slice(0, 500) : null,
      liveness_score: p.livenessScore ?? null, biometric_match: p.biometricMatch ?? null, attestation_responses_json: p.type === "CLOCK_OUT" ? p.attestation ?? null : null,
      project_id: p.projectId ?? null, task_id: p.taskId ?? null, cost_center_id: p.costCenterId ?? null, is_billable: p.isBillable ?? null,
      verdict: v.status, reject_code: v.status === "REJECTED" ? v.code : null, flags: v.flags, source: kiosk ? "KIOSK" : "DEVICE",
    };
    if (v.status === "ACCEPTED" && p.type === "CLOCK_IN") {
      const localDate = localParts(Date.parse(p.recordedAtUtc), ctx.timezone).date;
      const period = await periodFor(admin, a.org, ctx.employee.branch_id, localDate);
      const scheduledShift = await findShift(admin, employeeId, p.recordedAtUtc, ctx.policy.punchWindow.earlyClockInLimitMins);
      const { data: created, error } = await admin.rpc("tt_record_clock_in", {
        p_punch: row,
        p_work_date: localDate,
        p_shift: scheduledShift?.id ?? null,
        p_period: period?.id ?? null,
        p_provisional: presenceProofs.get(p.clientPunchId)?.result === "PROVISIONAL",
      });
      if (error?.message.includes("CLOCK_IN_BLOCKED_BY_PARTIAL_LEAVE") || error?.message.includes("CLOCK_IN_BLOCKED_BY_APPROVED_LEAVE")) {
        return json({ error: "CLOCK_IN_BLOCKED_BY_APPROVED_LEAVE", clientPunchId: p.clientPunchId }, 409);
      }
      if (error?.code === "23505") return json({ error: "CONCURRENT_OPEN_SESSION" }, 409);
      if (error?.message === "PERIOD_LOCKED" || error?.message === "TIMESHEET_APPROVED_REQUIRES_REJECTION") {
        return json({ error: error.message, clientPunchId: p.clientPunchId }, 409);
      }
      if (error || !isUuid(created)) return json({ error: "SESSION_CREATE_FAILED" }, 503);
      sessionId = created;
      continue;
    }

    const { error } = await admin.from("tt_time_punches_raw").insert(row);
    if (error) {
      if (error.code === "23505") { v.status = "DUPLICATE"; continue; } // carrera con otro envío del mismo lote
      return json({ error: "PUNCH_SAVE_FAILED", results: verdicts }, 500);
    }
    if (v.status === "ACCEPTED" && sessionId) { touched.add(sessionId); if (p.type === "CLOCK_OUT") { closed.push(sessionId); sessionId = null; } }
  }

  // Un reenvío después de un fallo a la mitad: las marcas ya guardadas vuelven como DUPLICATE.
  // Se reproyectan sus sesiones y se recalcula la jornada si alguna era salida.
  const duplicateIds = verdicts.filter(v => v.status === "DUPLICATE").map(v => v.clientPunchId);
  if (duplicateIds.length) {
    const { data: saved } = await admin.from("tt_time_punches_raw").select("work_session_id,punch_type,verdict").eq("organization_id", a.org).eq("employee_id", employeeId).in("client_punch_id", duplicateIds);
    const repair = sessionsToRepair(saved);
    for (const sid of repair.touched) touched.add(sid);
    for (const sid of repair.closed) if (!closed.includes(sid)) closed.push(sid);
  }
  // Proyección del estado de cada sesión tocada a partir de sus marcas (fuente de verdad).
  for (const sid of touched) {
    const { data: rows } = await admin.from("tt_time_punches_raw").select("*").eq("organization_id", a.org).eq("employee_id", employeeId).eq("work_session_id", sid).eq("verdict", "ACCEPTED");
    const proj = sessionProjection((rows ?? []).map(r => rowToPunch(r as never)));
    const anyFlag = (rows ?? []).some(r => (r.flags as string[]).length > 0 || r.signature_matches === false);
    await admin.from("tt_work_sessions").update({ ...proj, requires_review: anyFlag || undefined }).eq("organization_id", a.org).eq("employee_id", employeeId).eq("id", sid);
  }
  if (kiosk) await audit(admin, { organization_id: a.org, entity: "PUNCH", entity_id: employeeId, action: "KIOSK_PUNCH", actor_id: a.userId, new_value_json: { count: punches.length, identifiedWithPin: kioskIdentified } });

  const calculations = [];
  for (const sid of closed) {
    try { const c = await calculateAndPersist(admin, a.org, sid, null); calculations.push({ sessionId: sid, status: c.status, workedMinutes: c.result.workedMinutes, exceptions: c.result.exceptions.map(e => e.type) }); }
    catch (e) { calculations.push({ sessionId: sid, status: "CALCULATION_PENDING", error: (e as Error).message.split(":")[0] }); }
  }
  return json({ state: finalState, sessionId,
    results: verdicts.map(v => ({ clientPunchId:v.clientPunchId,status:v.status,code:v.code,
      flags:v.flags,presence:presenceProofs.get(v.clientPunchId)?.result??null })),
    calculations });
  } finally {
    await a.admin.rpc("tt_release_punch_lock", { p_org: a.org, p_employee: employeeId, p_lease: lease });
  }
}
