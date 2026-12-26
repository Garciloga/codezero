import { buildPayrollExport, type ExportRow } from "../../../../../../lib/time-tracking/payroll-export";
import { isUuid, json, readJson, sha256, ttActor } from "../../../../../../lib/time-tracking/server";
import type { PayBucket } from "../../../../../../lib/time-tracking/types";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * POST /api/v1/payroll-periods/{id}/lock — cierre de periodo y exportación a nómina (solo administradores).
 * Body: { organizationId, overrideReason? }
 * 1) tt_lock_payroll_period: rechaza si hay sesiones abiertas o bloqueadas por RR. HH. (siempre) y si hay
 *    anomalías pendientes o empleados sin aprobación del supervisor (salvo overrideReason ≥10 caracteres, auditado).
 * 2) Genera el payload garciloga.time-tracking.payroll.v1 + CSV (incluye ajustes retroactivos dirigidos a este periodo),
 *    lo guarda append-only con su SHA-256 y marca el periodo como EXPORTED.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) return json({ error: "NOT_FOUND" }, 404);
  const body = await readJson(req, 4096); if (!body) return json({ error: "INVALID_JSON" }, 400);
  const a = await ttActor(req, body.organizationId, { mutating: true, need: "admin", rate: ["tt-lock", 20] }); if ("error" in a) return a.error;
  const override = typeof body.overrideReason === "string" ? body.overrideReason.slice(0, 500) : null;
  const { data: period } = await a.admin.from("tt_payroll_periods").select("id,starts_on,ends_on,status,organization_id").eq("organization_id", a.org).eq("id", id).maybeSingle();
  if (!period) return json({ error: "NOT_FOUND" }, 404);
  if (period.status === "EXPORTED") return json({ error: "ALREADY_EXPORTED" }, 409);
  // Si un intento anterior cerró pero no alcanzó a exportar, se reanuda la exportación sin volver a cerrar.
  const { data: lock, error } = period.status === "LOCKED" ? { data: { resumed: true }, error: null } : await a.admin.rpc("tt_lock_payroll_period", { p_period: id, p_actor: a.userId, p_override_reason: override });
  if (error) {
    const m = error.message;
    const pending = /PENDING_ITEMS:(\d+):(\d+)/.exec(m), blocked = /BLOCKED_SESSIONS:(\d+)/.exec(m);
    if (pending) return json({ error: "PENDING_ITEMS", pendingExceptions: Number(pending[1]), unsignedEmployees: Number(pending[2]) }, 409);
    if (blocked) return json({ error: "BLOCKED_SESSIONS", sessions: Number(blocked[1]) }, 409);
    const code = /(ALREADY_LOCKED|OVERRIDE_REASON_TOO_SHORT|NOT_FOUND)/.exec(m)?.[1] ?? "LOCK_FAILED";
    return json({ error: code }, code === "NOT_FOUND" ? 404 : code === "LOCK_FAILED" ? 500 : 409);
  }
  const [{ data: cards }, { data: retro }, { data: settings }] = await Promise.all([
    a.admin.from("tt_calculated_timecards").select("employee_id,currency,tt_employees(employee_number),tt_timecard_pay_buckets(bucket,minutes,amount_cents)").eq("period_id", id),
    a.admin.from("tt_retroactive_adjustments").select("employee_id,bucket,delta_minutes,delta_amount_cents,tt_employees(employee_number)").eq("target_period_id", id).eq("exported", false),
    a.admin.from("tt_organization_settings").select("currency").eq("organization_id", a.org).maybeSingle(),
  ]);
  const num = (e: unknown) => ((Array.isArray(e) ? e[0] : e) as { employee_number?: string } | null)?.employee_number ?? null;
  const rows: ExportRow[] = [];
  for (const c of cards ?? []) for (const b of (c.tt_timecard_pay_buckets ?? []) as { bucket: PayBucket; minutes: number; amount_cents: number | null }[])
    rows.push({ employeeId: c.employee_id, employeeNumber: num(c.tt_employees), bucket: b.bucket, minutes: b.minutes, amountCents: b.amount_cents, isRetroactive: false });
  for (const r of retro ?? []) rows.push({ employeeId: r.employee_id, employeeNumber: num(r.tt_employees), bucket: r.bucket as PayBucket, minutes: r.delta_minutes, amountCents: r.delta_amount_cents, isRetroactive: true });
  const currency = (cards ?? [])[0]?.currency ?? settings?.currency ?? "MXN";
  const { payload, csv } = buildPayrollExport({ periodId: id, periodStart: period.starts_on, periodEnd: period.ends_on, currency, generatedAtUtc: new Date().toISOString() }, rows);
  const digest = sha256(JSON.stringify(payload));
  const { data: exp, error: xe } = await a.admin.from("tt_payroll_exports").insert({ organization_id: a.org, period_id: id, format: payload.format, payload, csv, sha256: digest, created_by: a.userId }).select("id").single();
  if (xe || !exp) return json({ error: "EXPORT_SAVE_FAILED", locked: true }, 500); // queda LOCKED; un nuevo POST reanuda la exportación
  const { error: me } = await a.admin.rpc("tt_mark_period_exported", { p_period: id, p_actor: a.userId, p_sha256: digest });
  if (me) return json({ error: "EXPORT_MARK_FAILED", exportId: exp.id, locked: true }, 500);
  return json({ status: "EXPORTED", lock, exportId: exp.id, sha256: digest, employees: payload.employees.length, payload, csv });
}
