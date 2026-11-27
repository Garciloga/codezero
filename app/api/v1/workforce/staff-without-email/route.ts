import { isUuid, json, readJson, ttActor } from "../../../../../lib/time-tracking/server";
import { isAcceptablePin, MAX_IMPORT_ROWS, staffErrorCode } from "../../../../../lib/workforce/staff-without-email.mjs";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * POST /api/v1/workforce/staff-without-email — solo responsable o administrador.
 * { organizationId, action:"import", rows:[{employeeNumber,displayName,branchCode?,department?,hiredOn?}] } (todo o nada, ≤1000)
 * { organizationId, action:"set_pin", employeeId, pin }   (6 dígitos; se guarda solo su hash)
 * { organizationId, action:"link", employeeId, userId }   (vincula la ficha con un miembro activo)
 */
export async function POST(req: Request) {
  const body = await readJson(req, 400_000);
  if (!body) return json({ error: "INVALID_JSON" }, 400);
  const a = await ttActor(req, body.organizationId, { mutating: true, need: "admin", rate: ["tt-staff-no-email", 60] });
  if ("error" in a) return a.error;
  const fail = (message: unknown) => { const code = staffErrorCode(message); return json({ error: code }, code === "FAILED" ? 503 : 409); };
  if (body.action === "import") {
    if (!Array.isArray(body.rows) || body.rows.length < 1 || body.rows.length > MAX_IMPORT_ROWS) return json({ error: "INVALID_BATCH" }, 400);
    const rows = body.rows.map((r: Record<string, unknown>) => ({
      employeeNumber: String(r?.employeeNumber ?? "").slice(0, 40), displayName: String(r?.displayName ?? "").slice(0, 120),
      branchCode: r?.branchCode ? String(r.branchCode).slice(0, 40) : undefined, department: r?.department ? String(r.department).slice(0, 120) : undefined,
      hiredOn: r?.hiredOn ? String(r.hiredOn).slice(0, 10) : undefined,
    }));
    const { data, error } = await a.admin.rpc("tt_import_staff_without_email", { p_org: a.org, p_actor: a.userId, p_rows: rows });
    return error ? fail(error.message) : json(data, 201);
  }
  if (body.action === "set_pin") {
    if (!isUuid(body.employeeId)) return json({ error: "NOT_FOUND" }, 404);
    if (!isAcceptablePin(body.pin)) return json({ error: "WEAK_PIN" }, 400);
    const { error } = await a.admin.rpc("tt_set_kiosk_pin", { p_org: a.org, p_actor: a.userId, p_employee: body.employeeId, p_pin: body.pin });
    return error ? fail(error.message) : json({ ok: true });
  }
  if (body.action === "link") {
    if (!isUuid(body.employeeId) || !isUuid(body.userId)) return json({ error: "NOT_FOUND" }, 404);
    const { error } = await a.admin.rpc("tt_link_employee_account", { p_org: a.org, p_actor: a.userId, p_employee: body.employeeId, p_user: body.userId });
    return error ? fail(error.message) : json({ ok: true });
  }
  return json({ error: "INVALID_ACTION" }, 400);
}
