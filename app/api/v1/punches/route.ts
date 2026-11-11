import { createHash } from "node:crypto";
import { canonicalPunchPayload, haversineMeters, validatePunchBatch, validatePunchShape, type IncomingPunch } from "../../../../lib/time-tracking/capture";
import { audit, calculateAndPersist, findShift, isUuid, json, loadEmployeeContext, periodFor, readJson, rowToPunch, sessionProjection, sha256, ttActor } from "../../../../lib/time-tracking/server";
import { localParts } from "../../../../lib/time-tracking/time";
import { isClockInBlocked } from "../../../../lib/leave/server";
import { canAccessEmployeeAttendance } from "../../../../lib/time-tracking/employee-attendance-access";
import {readEmploymentGuard} from "../../../../lib/hr/employment-window-server";
import {periodEditBlocker} from "../../../../lib/time-tracking/period-lock";
import type { SessionState } from "../../../../lib/time-tracking/types";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const MAX_BATCH = 50;

/**
 * POST /api/v1/punches — registra una o varias marcas (lote offline-first).
 * Body: { organizationId, employeeId?, isOfflineSync, deviceId?, deviceBootId?, deviceUptimeAtSendMs?, punches: IncomingPunch[] }
 * - employeeId solo lo puede indicar un supervisor (modo kiosco); por defecto se usa el empleado del usuario.
 * - Idempotente por clientPunchId: reenviar el mismo lote devuelve DUPLICATE para lo ya registrado.
 * - Las marcas rechazadas también se guardan (append-only) con su código para auditoría antifraude.
 * Respuesta 200: { state, sessionId, results: [{ clientPunchId, status, code, flags }], calculation? }
 */
export async function POST(req: Request) {
  const body = await readJson(req, 200_000);
  if (!body) return json({ error: "INVALID_JSON_OR_TOO_LARGE" }, 413);
  const a = await ttActor(req, body.organizationId, { mutating: true, need: "member", rate: ["tt-punch", 120] });
  if ("error" in a) return a.error;
  const kiosk = body.employeeId !== undefined && body.employeeId !== a.employeeId;
  if (kiosk && (!isUuid(body.employeeId) || !(await canAccessEmployeeAttendance(a, body.employeeId)))) return json({ error: "FORBIDDEN" }, 403);
  const employeeId = (kiosk ? body.employeeId : a.employeeId) as string | null;
  if (!employeeId) return json({ error: "NOT_AN_EMPLOYEE" }, 403);
  if (!Array.isArray(body.punches) || body.punches.length === 0 || body.punches.length > MAX_BATCH) return json({ error: "INVALID_BATCH", max: MAX_BATCH }, 400);
  for (const [i, p] of body.punches.entries()) { const code = validatePunchShape(p); if (code) return json({ error: code, index: i }, 400); }
  const punches = body.punches as IncomingPunch[];
  const isOffline = body.isOfflineSync === true;
  const uptime = Number.isSafeInteger(body.deviceUptimeAtSendMs) ? (body.deviceUptimeAtSendMs as number) : null;
  const bootId = typeof body.deviceBootId === "string" && body.deviceBootId.length <= 80 ? body.deviceBootId : null;
  const deviceId = typeof body.deviceId === "string" && body.deviceId.length <= 120 ? body.deviceId : null;
  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || null;
  const admin = a.admin, now = new Date().toISOString();

  const ctx = await loadEmployeeContext(admin, a.org, employeeId, now.slice(0, 10)).catch((e: Error) => { if (e.message.startsWith("POLICY_INVALID")) return "POLICY_INVALID" as const; throw e; });
  if (ctx === "POLICY_INVALID") return json({ error: "POLICY_INVALID" }, 409);
  if (!ctx) return json({ error: "EMPLOYEE_INACTIVE" }, 409);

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
  // Presence Shield is opt-in per branch: existing remote/hybrid policies stay intact.
  // Unverified offline sync can create only a provisional, auditable session.
  type PresenceProof={status:"VERIFIED"|"PENDING_REVIEW";challengeId:string|null;
    accuracyMeters:number|null;distanceMeters:number|null;reason:string};
  const presenceProofs=new Map<string,PresenceProof>();
  let presenceEnabled=false,presenceReviewPending=false;
  if(ctx.employee.branch_id){
    const {data:presenceSettings,error:presenceError}=await admin.from("tt_presence_settings")
      .select("enabled,radius_meters,gps_accuracy_limit_meters,offline_policy")
      .eq("organization_id",a.org).eq("branch_id",ctx.employee.branch_id).maybeSingle();
    if(presenceError)return json({error:"PRESENCE_SETTINGS_UNAVAILABLE"},503);
    if(presenceSettings?.enabled){
      presenceEnabled=true;
      const officeFences=ctx.geofences.filter(f=>f.kind==="CIRCLE");
      if(!officeFences.length)return json({error:"PRESENCE_OFFICE_NOT_CONFIGURED"},409);
      const knownIds=new Set((known??[]).map(row=>row.client_punch_id));
      const newEntries=punches.filter(p=>p.type==="CLOCK_IN"&&!knownIds.has(p.clientPunchId));
      if(!isOffline&&newEntries.length&&punches.length!==1)
        return json({error:"PRESENCE_SINGLE_CLOCK_IN_REQUIRED"},409);
      for(const p of newEntries){
        if(isOffline){
          presenceProofs.set(p.clientPunchId,{status:"PENDING_REVIEW",challengeId:null,
            accuracyMeters:p.geo?.accuracyMeters??null,distanceMeters:null,reason:"OFFLINE_SYNC_REVIEW_REQUIRED"});
          continue;
        }
        if(!p.presenceCode)return json({error:"PRESENCE_QR_REQUIRED"},409);
        if(!p.geo||p.geo.accuracyMeters==null||!Number.isFinite(p.geo.accuracyMeters))
          return json({error:"PRESENCE_GPS_REQUIRED"},409);
        if(p.geo.accuracyMeters>presenceSettings.gps_accuracy_limit_meters)
          return json({error:"PRESENCE_GPS_INACCURATE"},409);
        const distances=officeFences.map(f=>({f,d:haversineMeters(p.geo!,f.center)}));
        const closest=distances.sort((x,y)=>x.d-y.d)[0];
        if(!closest||closest.d>Math.min(presenceSettings.radius_meters,closest.f.radiusMeters))
          return json({error:"PRESENCE_OUTSIDE_OFFICE"},409);
        if(p.isMockLocation===true)return json({error:"MOCK_LOCATION_BLOCKED"},409);
        if(Math.abs(Date.now()-Date.parse(p.recordedAtUtc))>60_000)
          return json({error:"PRESENCE_CLOCK_STALE"},409);
        const hash=createHash("sha256").update(p.presenceCode).digest("hex");
        const {data:challenge,error:challengeError}=await admin.from("tt_presence_challenges")
          .select("id").eq("organization_id",a.org).eq("branch_id",ctx.employee.branch_id)
          .eq("token_hash",hash).gt("expires_at",new Date().toISOString()).maybeSingle();
        if(challengeError)return json({error:"PRESENCE_QR_CHECK_UNAVAILABLE"},503);
        if(!challenge)return json({error:"PRESENCE_QR_EXPIRED"},409);
        presenceProofs.set(p.clientPunchId,{
          status:"VERIFIED",challengeId:challenge.id,
          accuracyMeters:Math.round(p.geo.accuracyMeters),distanceMeters:Math.round(closest.d),reason:"GPS_AND_DYNAMIC_QR"
        });
      }
    }
  }
  const firstAt = punches.map(p => p.recordedAtUtc).sort()[0];
  const shift = await findShift(admin, employeeId, firstAt, ctx.policy.punchWindow.earlyClockInLimitMins);
  const { verdicts, finalState } = validatePunchBatch(punches, {
    serverNowUtc: now, ipAddress: ip, isOfflineSync: isOffline, deviceUptimeAtSendMs: uptime, deviceBootIdAtSend: bootId,
    state: (open?.state ?? "OUT_OF_SHIFT") as SessionState, lastClockOutUtc: lastClosed?.[0]?.clock_out_utc ?? null,
    openBreakStartUtc: open && open.state !== "WORKING" ? open.current_segment_start_utc : null, openBreakCode: open?.current_break_code ?? null,
    shift, policy:presenceEnabled&&isOffline?{
      ...ctx.policy,verification:{...ctx.policy.verification,gps:"SOFT_WARN_AND_FLAG" as const,
        wifi:"SOFT_WARN_AND_FLAG" as const,ip:"SOFT_WARN_AND_FLAG" as const}
    }:ctx.policy,
    geofences: ctx.geofences, knownClientPunchIds: new Set((known ?? []).map(k => k.client_punch_id)),
  });

  const byId = new Map(punches.map(p => [p.clientPunchId, p]));
  let sessionId: string | null = open?.id ?? null;
  const touched = new Set<string>();
  const closed: string[] = [];
  for (const v of verdicts) {
    if (v.status === "DUPLICATE") continue;
    const p = byId.get(v.clientPunchId)!;
    let presenceCheckId:string|null=null;
    const proof=presenceProofs.get(p.clientPunchId);
    if (v.status === "ACCEPTED" && p.type === "CLOCK_IN" && presenceEnabled){
      if(!proof)return json({error:"PRESENCE_PROOF_REQUIRED"},409);
      const {data:check,error:checkError}=await admin.from("tt_presence_checks").insert({
        organization_id:a.org,branch_id:ctx.employee.branch_id,employee_id:employeeId,
        client_punch_id:p.clientPunchId,challenge_id:proof.challengeId,
        status:proof.status,method:proof.status==="VERIFIED"?"GPS_DYNAMIC_QR":"OFFLINE_PROVISIONAL",
        reason:proof.reason,accuracy_meters:proof.accuracyMeters,distance_meters:proof.distanceMeters,
        recorded_at_utc:p.recordedAtUtc
      }).select("id").single();
      if(checkError||!check)return json({
        error:checkError?.code==="23505"?"PRESENCE_QR_ALREADY_USED":"PRESENCE_EVIDENCE_SAVE_FAILED"
      },409);
      presenceCheckId=check.id;
      if(proof.status==="PENDING_REVIEW")presenceReviewPending=true;
    }
    if (v.status === "ACCEPTED" && p.type === "CLOCK_IN") {
      const localDate = localParts(Date.parse(p.recordedAtUtc), ctx.timezone).date;
      const period = await periodFor(admin, a.org, ctx.employee.branch_id, localDate);
      const s = await findShift(admin, employeeId, p.recordedAtUtc, ctx.policy.punchWindow.earlyClockInLimitMins);
      const { data: created, error } = await admin.from("tt_work_sessions").insert({ organization_id: a.org, employee_id: employeeId, scheduled_shift_id: s?.id ?? null, period_id: period?.id ?? null, state: "WORKING", work_date_local: localDate, clock_in_utc: p.recordedAtUtc,
        requires_review:proof?.status==="PENDING_REVIEW" }).select("id").single();
      if (error || !created) return json({ error:
        error?.message?.includes("CLOCK_IN_BLOCKED_BY_PARTIAL_LEAVE") ||
        error?.message?.includes("CLOCK_IN_BLOCKED_BY_APPROVED_LEAVE")
          ? "CLOCK_IN_BLOCKED_BY_APPROVED_LEAVE"
          : error?.code === "23505" ? "CONCURRENT_OPEN_SESSION" : "SESSION_CREATE_FAILED",
        results: verdicts }, 409);
      sessionId = created.id;
      if(presenceCheckId){
        const {error:linkError}=await admin.from("tt_presence_checks")
          .update({work_session_id:sessionId}).eq("id",presenceCheckId).eq("organization_id",a.org);
        if(linkError)await admin.from("tt_work_sessions").update({requires_review:true})
          .eq("organization_id",a.org).eq("id",sessionId);
      }
    }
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
    const { error } = await admin.from("tt_time_punches_raw").insert(row);
    if (error) {
      if (error.code === "23505") { v.status = "DUPLICATE"; continue; } // carrera con otro envío del mismo lote
      return json({ error: "PUNCH_SAVE_FAILED", results: verdicts }, 500);
    }
    if (v.status === "ACCEPTED" && sessionId) { touched.add(sessionId); if (p.type === "CLOCK_OUT") { closed.push(sessionId); sessionId = null; } }
  }

  // Proyección del estado de cada sesión tocada a partir de sus marcas (fuente de verdad).
  for (const sid of touched) {
    const { data: rows } = await admin.from("tt_time_punches_raw").select("*").eq("organization_id", a.org).eq("employee_id", employeeId).eq("work_session_id", sid).eq("verdict", "ACCEPTED");
    const proj = sessionProjection((rows ?? []).map(r => rowToPunch(r as never)));
    const anyFlag = (rows ?? []).some(r => (r.flags as string[]).length > 0 || r.signature_matches === false);
    await admin.from("tt_work_sessions").update({ ...proj, requires_review: anyFlag || undefined }).eq("organization_id", a.org).eq("employee_id", employeeId).eq("id", sid);
  }
  if (kiosk) await audit(admin, { organization_id: a.org, entity: "PUNCH", entity_id: employeeId, action: "KIOSK_PUNCH", actor_id: a.userId, new_value_json: { count: punches.length } });

  const calculations = [];
  for (const sid of closed) {
    try { const c = await calculateAndPersist(admin, a.org, sid, null); calculations.push({ sessionId: sid, status: c.status, workedMinutes: c.result.workedMinutes, exceptions: c.result.exceptions.map(e => e.type) }); }
    catch (e) { calculations.push({ sessionId: sid, status: "CALCULATION_PENDING", error: (e as Error).message.split(":")[0] }); }
  }
  return json({ state: finalState, sessionId,
    presenceReviewPending,
    results: verdicts.map(v => ({ clientPunchId: v.clientPunchId, status: v.status, code: v.code, flags: v.flags })),
    calculations });
}
