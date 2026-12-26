import { createAdminSupabase } from "../../../../../lib/admin";
import { calculateAndPersist, isInternalCall, isUuid, json, readJson, ttActor } from "../../../../../lib/time-tracking/server";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * POST /api/v1/timecards/calculate — ejecuta el motor sobre una work_session y persiste cubetas, asignaciones
 * por proyecto y anomalías. Uso interno (Bearer $CRON_SECRET) o supervisor de la empresa.
 * Body: { organizationId, sessionId }  →  { status: CALCULATED|PROVISIONAL|RETROACTIVE, timecardId, result }
 * Si el periodo está cerrado no se modifica la tarjeta: se generan ajustes retroactivos.
 */
export async function POST(req: Request) {
  const body = await readJson(req, 4096);
  if (!body || !isUuid(body.organizationId) || !isUuid(body.sessionId)) return json({ error: "INVALID_REQUEST" }, 400);
  let admin, actor: string | null = null;
  if (isInternalCall(req)) admin = createAdminSupabase();
  else { const a = await ttActor(req, body.organizationId, { mutating: true, need: "manager", rate: ["tt-calc", 300] }); if ("error" in a) return a.error; admin = a.admin; actor = a.userId; }
  try {
    const out = await calculateAndPersist(admin, body.organizationId, body.sessionId, actor);
    return json({ status: out.status, timecardId: out.timecardId, retroactiveAdjustments: out.retroactiveAdjustments, result: out.result });
  } catch (e) {
    const code = (e as Error).message.split(":")[0];
    return json({ error: code }, code === "SESSION_NOT_FOUND" ? 404 : code === "POLICY_INVALID" || code === "EMPLOYEE_INACTIVE" || code === "TIMESHEET_APPROVED_REQUIRES_REJECTION" ? 409 : code === "TIMESHEET_SIGNOFF_UNAVAILABLE" ? 503 : 500);
  }
}
