import { PUNCH_TYPES } from "../../../../../lib/time-tracking/types";
import { audit, isUuid, json, loadEmployeeContext, readJson, ttActor } from "../../../../../lib/time-tracking/server";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
const REASONS = ["FORGOT_PUNCH", "DEVICE_FAILURE", "NO_CONNECTIVITY", "WRONG_PROJECT", "OTHER"];

/**
 * POST /api/v1/punches/correction-request — el empleado solicita agregar una marca olvidada.
 * Body: { organizationId, workSessionId?, type, breakKind?, requestedAtUtc, reasonCode, comment? }
 * Límite mensual: policy.exceptions.maxMonthlyCorrectionRequests (por mes calendario UTC).
 * La marca solo se crea cuando un supervisor la aprueba (…/correction-request/{id}/review).
 */
export async function POST(req: Request) {
  const body = await readJson(req, 8192); if (!body) return json({ error: "INVALID_JSON" }, 400);
  const a = await ttActor(req, body.organizationId, { mutating: true, need: "member", rate: ["tt-correction", 30] }); if ("error" in a) return a.error;
  if (!a.employeeId) return json({ error: "NOT_AN_EMPLOYEE" }, 403);
  if (!PUNCH_TYPES.includes(body.type as never)) return json({ error: "INVALID_TYPE" }, 400);
  if (body.type === "BREAK_START" && body.breakKind !== "PAID_REST" && body.breakKind !== "UNPAID_MEAL") return json({ error: "BREAK_KIND_REQUIRED" }, 400);
  if (!REASONS.includes(body.reasonCode as string)) return json({ error: "INVALID_REASON" }, 400);
  if (body.comment != null && (typeof body.comment !== "string" || body.comment.length > 1000)) return json({ error: "INVALID_COMMENT" }, 400);
  const at = typeof body.requestedAtUtc === "string" ? Date.parse(body.requestedAtUtc) : NaN;
  if (!Number.isFinite(at) || at > Date.now() || Date.now() - at > 31 * 86_400_000) return json({ error: "INVALID_REQUESTED_AT" }, 400);
  if (body.workSessionId != null && !isUuid(body.workSessionId)) return json({ error: "INVALID_SESSION" }, 400);
  if (body.type !== "CLOCK_IN" && !body.workSessionId) return json({ error: "SESSION_REQUIRED" }, 400);
  if (body.workSessionId) {
    const { data: s } = await a.admin.from("tt_work_sessions").select("id").eq("id", body.workSessionId).eq("employee_id", a.employeeId).maybeSingle();
    if (!s) return json({ error: "INVALID_SESSION" }, 404);
  }
  const ctx = await loadEmployeeContext(a.admin, a.org, a.employeeId, new Date().toISOString().slice(0, 10)).catch(() => null);
  if (!ctx) return json({ error: "EMPLOYEE_INACTIVE" }, 409);
  const monthStart = new Date(); monthStart.setUTCDate(1); monthStart.setUTCHours(0, 0, 0, 0);
  const { count } = await a.admin.from("tt_correction_requests").select("id", { count: "exact", head: true }).eq("employee_id", a.employeeId).gte("created_at", monthStart.toISOString()).neq("status", "CANCELLED");
  if ((count ?? 0) >= ctx.policy.exceptions.maxMonthlyCorrectionRequests) return json({ error: "MONTHLY_CORRECTION_LIMIT", limit: ctx.policy.exceptions.maxMonthlyCorrectionRequests }, 429);
  const { data, error } = await a.admin.from("tt_correction_requests").insert({ organization_id: a.org, employee_id: a.employeeId, work_session_id: body.workSessionId ?? null, requested_type: body.type, requested_break_kind: body.breakKind ?? null, requested_at_utc: new Date(at).toISOString(), reason_code: body.reasonCode, comment: body.comment ?? null, requested_by: a.userId }).select("id,status").single();
  if (error || !data) return json({ error: "CORRECTION_SAVE_FAILED" }, 500);
  await audit(a.admin, { organization_id: a.org, entity: "CORRECTION", entity_id: data.id, action: "REQUEST", actor_id: a.userId, new_value_json: { type: body.type, requestedAtUtc: new Date(at).toISOString(), reasonCode: body.reasonCode } });
  return json({ id: data.id, status: data.status, remainingThisMonth: ctx.policy.exceptions.maxMonthlyCorrectionRequests - (count ?? 0) - 1 }, 201);
}
