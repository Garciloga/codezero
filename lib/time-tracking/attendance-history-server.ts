import "server-only";
import { readEmploymentGuard } from "../hr/employment-window-server";
import { canAccessEmployeeAttendance } from "./employee-attendance-access";
import { isValidTimeZone } from "./time.ts";
import { addDays, buildHistory, localDay, type History, type HistoryInput } from "./attendance-history.ts";
import type { TtActor } from "./server";

export type HistoryEmployee = { id: string; displayName: string; employeeNumber: string; active: boolean; hiredOn: string | null; terminatedOn: string | null; firstStart: string | null };
export type HistoryResult =
  | { status: "forbidden" }
  | { status: "error"; code: string }
  | { status: "ok"; employee: HistoryEmployee; history: History; timeZone: string };

const ROW_LIMIT = 1000;
// Categorías cuyo detalle es dato de salud/personal: nunca se exponen, solo "Ausencia autorizada".
const VACATION_CATEGORIES = new Set(["VACATION_STATUTORY", "PERSONAL_PTO", "COMP_TIME_USED"]);

/**
 * Carga el historial de un trabajador. Falla cerrado:
 *  - sin acceso (empleado ajeno, líder sin relación directa activa, otra empresa,
 *    exempleado sin ser admin) => "forbidden", indistinguible de "no existe";
 *  - cualquier error de consulta o resultado truncado => "error" (nunca ceros).
 * Todas las consultas van acotadas por organización y empleado.
 */
export async function loadAttendanceHistory(actor: TtActor, targetEmployeeId: unknown, range: { from: string; to: string }, orgTimeZone: string, now = new Date()): Promise<HistoryResult> {
  if (!(await canAccessEmployeeAttendance(actor, targetEmployeeId))) return { status: "forbidden" };
  const employeeId = targetEmployeeId as string, org = actor.org, admin = actor.admin;
  const { data: emp, error: empError } = await admin.from("tt_employees")
    .select("id,user_id,display_name,employee_number,active,hired_on,terminated_on,timezone,branch_id")
    .eq("organization_id", org).eq("id", employeeId).maybeSingle();
  if (empError) return { status: "error", code: "EMPLOYEE_UNAVAILABLE" };
  if (!emp) return { status: "forbidden" };
  let employment;
  try { employment = await readEmploymentGuard(admin, org, emp); } catch { return { status: "error", code: "EMPLOYMENT_WINDOW_UNAVAILABLE" }; }
  const timeZone = isValidTimeZone(emp.timezone) ? emp.timezone : orgTimeZone;
  const lower = addDays(range.from, -2) + "T00:00:00Z", upper = addDays(range.to, 3) + "T00:00:00Z";

  const [shifts, punches, cards, exceptions, corrections, overtime, leaves, periods] = await Promise.all([
    admin.from("tt_shifts_scheduled").select("start_utc,end_utc,expected_break_minutes,status").eq("organization_id", org).eq("employee_id", employeeId)
      .gte("start_utc", lower).lt("start_utc", upper).neq("status", "CANCELLED").limit(ROW_LIMIT),
    admin.from("tt_time_punches_raw").select("id,punch_type,break_kind,recorded_at_utc,source").eq("organization_id", org).eq("employee_id", employeeId)
      .eq("verdict", "ACCEPTED").gte("recorded_at_utc", lower).lt("recorded_at_utc", upper).order("recorded_at_utc").limit(ROW_LIMIT),
    admin.from("tt_calculated_timecards").select("id,work_date_local,worked_minutes,overtime_minutes,status,approved_by,approved_at").eq("organization_id", org).eq("employee_id", employeeId)
      .gte("work_date_local", range.from).lte("work_date_local", range.to).limit(ROW_LIMIT),
    admin.from("tt_attendance_exceptions").select("id,exception_type,severity,occurred_at_utc,resolution,resolved_by,resolved_at,resolution_comment").eq("organization_id", org).eq("employee_id", employeeId)
      .gte("occurred_at_utc", lower).lt("occurred_at_utc", upper).limit(ROW_LIMIT),
    admin.from("tt_correction_requests").select("id,requested_type,requested_at_utc,reason_code,status,requested_by,reviewed_by,reviewed_at,review_comment,created_at").eq("organization_id", org).eq("employee_id", employeeId)
      .gte("requested_at_utc", lower).lt("requested_at_utc", upper).limit(ROW_LIMIT),
    admin.from("tt_overtime_requests").select("id,work_date_local,requested_minutes,status,created_at,decided_at").eq("organization_id", org).eq("employee_id", employeeId)
      .gte("work_date_local", range.from).lte("work_date_local", range.to).limit(ROW_LIMIT),
    admin.from("leave_requests").select("id,start_date,end_date,status,net_deductible_units,time_off_policies(category)").eq("tenant_id", org).eq("employee_id", employeeId)
      .lte("start_date", range.to).gte("end_date", range.from).limit(ROW_LIMIT),
    admin.from("tt_payroll_periods").select("id,branch_id,starts_on,ends_on,status").eq("organization_id", org).lte("starts_on", range.to).gte("ends_on", range.from).limit(100),
  ]);
  if ((periods.data?.length ?? 0) >= 100) return { status: "error", code: "HISTORY_TOO_LARGE" };
  const all = [shifts, punches, cards, exceptions, corrections, overtime, leaves, periods];
  if (all.some(r => r.error)) return { status: "error", code: "HISTORY_QUERY_FAILED" };
  // Un resultado truncado se reporta como error: nunca se muestra un total incompleto como si fuera real.
  if (all.some(r => (r.data?.length ?? 0) >= ROW_LIMIT)) return { status: "error", code: "HISTORY_TOO_LARGE" };

  const periodIds = (periods.data ?? []).map(p => p.id), otIds = (overtime.data ?? []).map(o => o.id);
  const [signoffs, steps] = await Promise.all([
    periodIds.length ? admin.from("tt_employee_period_signoffs").select("period_id,status,employee_signed_at,supervisor_approved_at").eq("organization_id", org).eq("employee_id", employeeId).in("period_id", periodIds) : Promise.resolve({ data: [], error: null }),
    otIds.length ? admin.from("tt_overtime_approval_steps").select("request_id,stage_number,status,decided_by_actor_id").eq("organization_id", org).in("request_id", otIds).in("status", ["APPROVED", "REJECTED"]) : Promise.resolve({ data: [], error: null }),
  ]);
  if (signoffs.error || steps.error) return { status: "error", code: "HISTORY_QUERY_FAILED" };

  const decider = new Map<string, string>();
  for (const s of [...(steps.data ?? [])].sort((a, b) => a.stage_number - b.stage_number)) if (s.decided_by_actor_id) decider.set(s.request_id, s.decided_by_actor_id);
  const userIds = new Set<string>();
  for (const c of cards.data ?? []) if (c.approved_by) userIds.add(c.approved_by);
  for (const e of exceptions.data ?? []) if (e.resolved_by) userIds.add(e.resolved_by);
  for (const c of corrections.data ?? []) { userIds.add(c.requested_by); if (c.reviewed_by) userIds.add(c.reviewed_by); }
  for (const id of decider.values()) userIds.add(id);
  const names = new Map<string, string>();
  if (userIds.size) {
    const { data: people, error } = await admin.from("tt_employees").select("user_id,display_name").eq("organization_id", org).in("user_id", [...userIds]);
    if (error) return { status: "error", code: "HISTORY_QUERY_FAILED" };
    for (const p of people ?? []) if (p.user_id) names.set(p.user_id, p.display_name);
  }
  const signoffById = new Map((signoffs.data ?? []).map(s => [s.period_id, s]));
  const input: HistoryInput = {
    from: range.from, to: range.to, today: localDay(now.toISOString(), timeZone), timeZone, employment, names,
    shifts: (shifts.data ?? []).map(s => ({ startUtc: s.start_utc, endUtc: s.end_utc, expectedBreakMinutes: s.expected_break_minutes, status: s.status })),
    punches: (punches.data ?? []).map(p => ({ id: p.id, type: p.punch_type, breakKind: p.break_kind, atUtc: p.recorded_at_utc, source: p.source })),
    timecards: (cards.data ?? []).map(c => ({ id: c.id, date: c.work_date_local, workedMinutes: c.worked_minutes, overtimeMinutes: c.overtime_minutes, status: c.status, approvedBy: c.approved_by, approvedAt: c.approved_at })),
    exceptions: (exceptions.data ?? []).map(e => ({ id: e.id, type: e.exception_type, severity: e.severity, atUtc: e.occurred_at_utc, resolution: e.resolution, resolvedBy: e.resolved_by, resolvedAt: e.resolved_at, comment: e.resolution_comment })),
    corrections: (corrections.data ?? []).map(c => ({ id: c.id, punchType: c.requested_type, requestedAtUtc: c.requested_at_utc, reason: c.reason_code, status: c.status, requestedBy: c.requested_by, createdAt: c.created_at, reviewedBy: c.reviewed_by, reviewedAt: c.reviewed_at, reviewComment: c.review_comment })),
    overtime: (overtime.data ?? []).map(o => ({ id: o.id, date: o.work_date_local, requestedMinutes: o.requested_minutes, status: o.status, createdAt: o.created_at, decidedAt: o.decided_at, decidedBy: decider.get(o.id) ?? null })),
    leaves: (leaves.data ?? []).map(l => {
      const policy = (Array.isArray(l.time_off_policies) ? l.time_off_policies[0] : l.time_off_policies) as { category?: string } | null | undefined;
      return { id: l.id, start: l.start_date, end: l.end_date, status: l.status, units: l.net_deductible_units == null ? null : Number(l.net_deductible_units),
        policyName: policy?.category && VACATION_CATEGORIES.has(policy.category) ? "Vacaciones / permiso" : "Ausencia autorizada" };
    }),
    // Todo periodo aplicable (de toda la empresa o de la sucursal de la persona) aparece: sin registro = "NONE".
    signoffs: (periods.data ?? []).filter(p => !p.branch_id || p.branch_id === emp.branch_id).map(p => {
      const s = signoffById.get(p.id);
      return { periodId: p.id, startsOn: p.starts_on, endsOn: p.ends_on, periodStatus: p.status, status: s?.status ?? "NONE",
        employeeSignedAt: s?.employee_signed_at ?? null, supervisorApprovedAt: s?.supervisor_approved_at ?? null };
    }),
  };
  return {
    status: "ok", timeZone, history: buildHistory(input),
    employee: { id: emp.id, displayName: emp.display_name, employeeNumber: emp.employee_number, active: emp.active, hiredOn: emp.hired_on, terminatedOn: emp.terminated_on, firstStart: employment.firstStart },
  };
}
