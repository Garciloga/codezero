import { createAdminSupabase } from "../../../../../lib/admin";
import { consumeRateLimit } from "../../../../../lib/rate-limit";
import { isTrustedBrowserRequest } from "../../../../../lib/security";
import { createServerSupabase } from "../../../../../lib/supabase-server";
import { isUuid, json, readJson, sha256, ttActor } from "../../../../../lib/time-tracking/server";
import { sanitizeRecoveryPunches } from "../../../../../lib/time-tracking/offline-recovery.mjs";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const SUBMIT_ERRORS: Record<string, [string, number]> = {
  NOT_AN_EMPLOYEE: ["NOT_AN_EMPLOYEE", 403],
  EMPLOYEE_ACTIVE: ["EMPLOYEE_ACTIVE", 409],
  OFFLINE_RECOVERY_LIMIT: ["OFFLINE_RECOVERY_LIMIT", 429],
};

/**
 * POST /api/v1/punches/offline-recovery — Body: { organizationId, expectedEmployeeId, punches[] }.
 * Para quien ya no puede sincronizar porque su acceso terminó: entrega a RR. HH. las marcas que su
 * dispositivo conserva. No crea marcas, jornadas ni horas pagables; queda como evidencia por revisar.
 * La sesión del usuario identifica a la persona; la empresa solo acepta su propia ficha de asistencia.
 */
export async function POST(req: Request) {
  if (!isTrustedBrowserRequest(req)) return json({ error: "INVALID_ORIGIN" }, 403);
  const body = await readJson(req, 131_072);
  if (!body) return json({ error: "INVALID_JSON" }, 400);
  if (!isUuid(body.organizationId)) return json({ error: "INVALID_ORGANIZATION" }, 400);
  if (!isUuid(body.expectedEmployeeId)) return json({ error: "NOT_AN_EMPLOYEE" }, 403);
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return json({ error: "AUTH_REQUIRED" }, 401);
  const limit = await consumeRateLimit(`tt-offline-recovery:${user.id}`, 10, 600);
  if (!limit.allowed) return json({ error: "RATE_LIMITED" }, 429);
  const parsed = sanitizeRecoveryPunches(body.punches);
  if (!parsed.ok) return json({ error: parsed.error, index: parsed.index }, 400);
  const admin = createAdminSupabase();
  const { data, error } = await admin.rpc("tt_submit_offline_recovery", {
    p_org: body.organizationId, p_user: user.id, p_expected_employee: body.expectedEmployeeId, p_punches: parsed.punches,
    p_sha: sha256(parsed.canonical), p_first: parsed.firstRecordedAt, p_last: parsed.lastRecordedAt,
  });
  if (error) {
    const known = Object.keys(SUBMIT_ERRORS).find(code => String(error.message).includes(code));
    // Unknown employee and unknown organization share one answer to avoid tenant probing.
    if (known) return json({ error: SUBMIT_ERRORS[known][0] }, SUBMIT_ERRORS[known][1]);
    return json({ error: "OFFLINE_RECOVERY_UNAVAILABLE" }, 503);
  }
  const result = data as { id: string; status: string; punchCount: number; replayed: boolean };
  return json(result, result.replayed ? 200 : 201);
}

/** GET /api/v1/punches/offline-recovery?organizationId=&cursor= — bandeja de RR. HH. (responsable o administrador). */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const a = await ttActor(req, url.searchParams.get("organizationId"), { mutating: false, need: "admin", rate: ["tt-offline-recovery-list", 120] });
  if ("error" in a) return a.error;
  const cursor = url.searchParams.get("cursor");
  let query = a.admin.from("tt_offline_recovery_submissions")
    .select("id,employee_id,punches,punch_count,first_recorded_at,last_recorded_at,payload_sha256,created_at", { count: "exact" })
    .eq("organization_id", a.org).eq("status", "PENDING")
    .order("created_at").order("id").limit(25);
  if (cursor) {
    const [stamp, afterId] = cursor.split("|");
    const at = Date.parse(stamp ?? "");
    if (!Number.isFinite(at) || !isUuid(afterId)) return json({ error: "INVALID_CURSOR" }, 400);
    if (!/^[0-9T:.+\- ]{19,40}$/.test(stamp)) return json({ error: "INVALID_CURSOR" }, 400);
    // Keep the database timestamp verbatim (microseconds) so ties on created_at page by id.
    query = query.or(`created_at.gt."${stamp}",and(created_at.eq."${stamp}",id.gt.${afterId})`);
  }
  const { data, count, error } = await query;
  if (error) return json({ error: "OFFLINE_RECOVERY_UNAVAILABLE" }, 503);
  const ids = [...new Set((data ?? []).map(row => row.employee_id))];
  const { data: people, error: peopleError } = ids.length
    ? await a.admin.from("tt_employees").select("id,user_id,display_name,employee_number").eq("organization_id", a.org).in("id", ids)
    : { data: [], error: null };
  if (peopleError) return json({ error: "OFFLINE_RECOVERY_UNAVAILABLE" }, 503);
  const byId = new Map((people ?? []).map(p => [p.id, p]));
  const items = (data ?? []).map(row => {
    const person = byId.get(row.employee_id);
    return {
      id: row.id, punches: row.punches, punchCount: row.punch_count,
      firstRecordedAt: row.first_recorded_at, lastRecordedAt: row.last_recorded_at,
      fingerprint: String(row.payload_sha256).slice(0, 12), submittedAt: row.created_at,
      employeeName: person ? `${person.display_name} (${person.employee_number})` : "Empleado",
      self: person?.user_id === a.userId,
    };
  });
  const last = data?.[data.length - 1];
  return json({ items, total: count ?? null, nextCursor: last && (count ?? 0) > items.length ? `${last.created_at}|${last.id}` : null });
}
