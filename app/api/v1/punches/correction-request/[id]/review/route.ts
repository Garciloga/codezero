import { replay } from "../../../../../../../lib/time-tracking/state-machine";
import { audit, calculateAndPersist, isUuid, json, loadEmployeeContext, periodFor, readJson, rowToPunch, sessionProjection, sha256, ttActor } from "../../../../../../../lib/time-tracking/server";
import { localParts } from "../../../../../../../lib/time-tracking/time";
import {periodEditBlocker} from "../../../../../../../lib/time-tracking/period-lock";
import { withPunchLock } from "../../../../../../../lib/time-tracking/punch-lock-server";
import type { RawPunch } from "../../../../../../../lib/time-tracking/types";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * POST /api/v1/punches/correction-request/{id}/review — Body: { organizationId, decision: APPROVE|REJECT, comment? }
 * Al aprobar se agrega una marca append-only con source=CORRECTION (la marca original nunca se edita),
 * se valida que la secuencia resultante sea coherente, se registra en la bitácora y se recalcula la sesión.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) return json({ error: "NOT_FOUND" }, 404);
  const body = await readJson(req, 8192); if (!body) return json({ error: "INVALID_JSON" }, 400);
  const a = await ttActor(req, body.organizationId, { mutating: true, need: "manager", rate: ["tt-review", 300] }); if ("error" in a) return a.error;
  if (body.decision !== "APPROVE" && body.decision !== "REJECT") return json({ error: "INVALID_DECISION" }, 400);
  if (body.comment != null && (typeof body.comment !== "string" || body.comment.length > 1000)) return json({ error: "INVALID_COMMENT" }, 400);
  const { data: cr } = await a.admin.from("tt_correction_requests").select("*").eq("organization_id", a.org).eq("id", id).maybeSingle();
  if (!cr) return json({ error: "NOT_FOUND" }, 404);
  if (cr.employee_id === a.employeeId) return json({ error: "SELF_REVIEW_FORBIDDEN" }, 403);
  if (cr.status !== "PENDING") return json({ error: "ALREADY_REVIEWED" }, 409);
  const reviewed = { reviewed_by: a.userId, reviewed_at: new Date().toISOString(), review_comment: body.comment ?? null };
  if (body.decision === "REJECT") {
    await a.admin.from("tt_correction_requests").update({ ...reviewed, status: "REJECTED" }).eq("id", id).eq("status", "PENDING");
    await audit(a.admin, { organization_id: a.org, entity: "CORRECTION", entity_id: id, action: "REJECT", actor_id: a.userId, comment: (body.comment as string) ?? null });
    return json({ status: "REJECTED" });
  }
  return withPunchLock(a.admin, a.org, cr.employee_id, async () => {
  // Bloque 9: la corrección se aplica en serie con las marcas de la persona; revalida que siga pendiente.
  const { data: fresh } = await a.admin.from("tt_correction_requests").select("status").eq("organization_id", a.org).eq("id", id).maybeSingle();
  if (fresh?.status !== "PENDING") return json({ error: "ALREADY_REVIEWED" }, 409);
  const ctx = await loadEmployeeContext(a.admin, a.org, cr.employee_id, String(cr.requested_at_utc).slice(0, 10)).catch(() => null);
  if (!ctx) return json({ error: "EMPLOYEE_INACTIVE" }, 409);
  const localDate=localParts(Date.parse(cr.requested_at_utc),ctx.timezone).date;
  // The original punch and previously approved timecard are immutable until
  // HR/supervisor explicitly withdraws signoff on an open review period.
  let blocker:Awaited<ReturnType<typeof periodEditBlocker>>;
  try{blocker=await periodEditBlocker(a.admin,a.org,cr.employee_id,localDate,ctx.employee.branch_id);}
  catch{return json({error:"PERIOD_EDIT_GUARD_UNAVAILABLE"},503);}
  if(blocker)return json({error:blocker},409);
  let sessionId: string | null = cr.work_session_id;
  if (!sessionId) {
    const localDate = localParts(Date.parse(cr.requested_at_utc), ctx.timezone).date;
    const period = await periodFor(a.admin, a.org, ctx.employee.branch_id, localDate);
    const { data: s, error } = await a.admin.from("tt_work_sessions").insert({ organization_id: a.org, employee_id: cr.employee_id, period_id: period?.id ?? null, state: "OUT_OF_SHIFT", work_date_local: localDate }).select("id").single();
    if (error || !s) return json({ error: "SESSION_CREATE_FAILED" }, 500);
    sessionId = s.id;
  }
  const { data: rows } = await a.admin.from("tt_time_punches_raw").select("*").eq("work_session_id", sessionId).eq("verdict", "ACCEPTED");
  const existing = (rows ?? []).map(r => rowToPunch(r as never));
  const candidate: RawPunch = { id: "candidate", clientPunchId: `corr-${id}`, type: cr.requested_type, recordedAtUtc: new Date(cr.requested_at_utc).toISOString(), receivedAtUtc: new Date().toISOString(), timezoneOffsetMinutes: localParts(Date.parse(cr.requested_at_utc), ctx.timezone).offsetMinutes, ianaTimezone: ctx.timezone, breakKind: cr.requested_break_kind ?? undefined, isOfflineSync: false };
  const seq = [...existing, candidate].sort((x, y) => Date.parse(x.recordedAtUtc) - Date.parse(y.recordedAtUtc));
  const check = replay("OUT_OF_SHIFT", seq.map(p => ({ type: p.type, breakKind: p.breakKind })));
  if (check.errors.length) return json({ error: "CORRECTION_BREAKS_SEQUENCE", detail: check.errors }, 409);
  const payload = { correctionRequestId: id, type: candidate.type, recordedAtUtc: candidate.recordedAtUtc, approvedBy: a.userId };
  const { data: punch, error: pe } = await a.admin.from("tt_time_punches_raw").insert({
    organization_id: a.org, employee_id: cr.employee_id, work_session_id: sessionId, client_punch_id: candidate.clientPunchId, punch_type: candidate.type, break_kind: candidate.breakKind ?? null,
    recorded_at_utc: candidate.recordedAtUtc, timezone_offset_minutes: candidate.timezoneOffsetMinutes, iana_timezone: ctx.timezone, payload_sha256: sha256(JSON.stringify(payload)),
    verdict: "ACCEPTED", source: "CORRECTION", correction_request_id: id,
  }).select("id").single();
  if(pe||!punch){
    const dbError=String(pe?.message??"");
    const code=pe?.code==="23505"?"ALREADY_APPLIED":
      dbError.includes("TIMESHEET_APPROVED_REQUIRES_REJECTION")?"TIMESHEET_APPROVED_REQUIRES_REJECTION":
      dbError.includes("PERIOD_LOCKED")?"PERIOD_LOCKED":"PUNCH_SAVE_FAILED";
    return json({error:code},409);
  }
  await a.admin.from("tt_correction_requests").update({ ...reviewed, status: "APPROVED", created_punch_id: punch.id, work_session_id: sessionId }).eq("id", id);
  const proj = sessionProjection(seq.map(p => (p.id === "candidate" ? { ...p, id: punch.id } : p)));
  await a.admin.from("tt_work_sessions").update(proj).eq("id", sessionId);
  await audit(a.admin, { organization_id: a.org, entity: "PUNCH", entity_id: punch.id, action: "CORRECTION_APPROVED", actor_id: a.userId, new_value_json: payload, reason_code: cr.reason_code, comment: (body.comment as string) ?? null });
  let calculation = null;
  if (proj.state === "COMPLETED") { try { calculation = (await calculateAndPersist(a.admin, a.org, sessionId!, a.userId)).status; } catch (e) { calculation = `FAILED:${(e as Error).message.split(":")[0]}`; } }
  return json({ status: "APPROVED", punchId: punch.id, sessionId, sessionState: proj.state, calculation });
  });
}
