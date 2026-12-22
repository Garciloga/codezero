import "server-only";
/**
 * Capa de servidor de Time Tracking: autorización, carga de contexto, ejecución del motor y persistencia.
 * La autorización se decide en BD (tt_my_context → derecho `time_tracking` + rol en la empresa) con la sesión
 * del usuario; las escrituras de captura/cálculo usan service_role después de esa verificación.
 */
import { createHash, timingSafeEqual } from "node:crypto";
import {readEmploymentGuard} from "../hr/employment-window-server";
import { createAdminSupabase } from "../admin";
import {readWorkforcePermission, type WorkforcePermissionModule} from "../workforce-permissions-server";
import { createServerSupabase } from "../supabase-server";
import { isTrustedBrowserRequest } from "../security";
import { consumeRateLimit } from "../rate-limit";
import { calculateDailyTimecard } from "./engine.ts";
import {loadApprovedPartialLeaveIntervals} from "./leave-coverage-server";
import { resolvePolicy, validatePolicy, type PolicyAssignment, type PolicyLevel } from "./policy.ts";
import { effectiveMexicanPolicy } from "./mx-compliance.ts";
import { replay } from "./state-machine.ts";
import { isValidTimeZone, localParts } from "./time.ts";
import type { AttendancePolicy, CalcResult, Geofence, PolicyPatch, RawPunch, ScheduledShift, SessionState, WeekToDate } from "./types.ts";

export const ENGINE_VERSION = "tt-engine-2026-11-05-leave-reconcile";
type Admin = ReturnType<typeof createAdminSupabase>;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (v: unknown): v is string => typeof v === "string" && UUID.test(v);
export const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
export const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
const MANAGER = ["owner", "admin", "manager", "supervisor"];

export type TtActor = { admin: Admin; userId: string; org: string; role: string; employeeId: string | null; isManager: boolean; isAdmin: boolean };

/** Usuario autenticado con el módulo contratado en la empresa. Respuesta idéntica para "no existe" y "sin acceso". */
export async function ttActor(req: Request, org: unknown, opts: { mutating: boolean; need: "member" | "manager" | "admin"; rate?: [string, number] }): Promise<{ error: Response } | TtActor> {
  if (opts.mutating && !isTrustedBrowserRequest(req)) return { error: json({ error: "INVALID_ORIGIN" }, 403) };
  if (!isUuid(org)) return { error: json({ error: "INVALID_ORGANIZATION" }, 400) };
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: json({ error: "AUTH_REQUIRED" }, 401) };
  if (opts.rate) { const r = await consumeRateLimit(`${opts.rate[0]}:${user.id}`, opts.rate[1], 600); if (!r.allowed) return { error: json({ error: "RATE_LIMITED" }, 429) }; }
  const pathname = new URL(req.url).pathname;
  const leaveRequest = /^\/api\/v1\/leave(?:\/|$)/.test(pathname);
  const custom = await supabase.rpc("custom_workforce_context", {p_org:org,p_module:leaveRequest?"time_off":"time_tracking"});
  if(custom.error)return {error:json({error:"PERMISSION_CHECK_UNAVAILABLE"},503)};
  const {data:ctx,error} = custom.data?.managed===true ? {data:custom.data,error:null} : await supabase.rpc("tt_my_context", {p_org:org});
  const role = (ctx as { role?: string | null } | null)?.role ?? null;
  if (error || !role) return { error: json({ error: "MODULE_NOT_AVAILABLE" }, 403) };
  const isAdmin = role === "owner" || role === "admin", isManager = MANAGER.includes(role);
  if ((opts.need === "manager" && !isManager) || (opts.need === "admin" && !isAdmin)) return { error: json({ error: "FORBIDDEN" }, 403) };
  // A member's view/edit grant is checked on every request, not trusted from
  // the UI. Admin-only leave policy, assignment and ledger mutations still
  // require owner/admin above, irrespective of any module grant.
  const workforceModule: WorkforcePermissionModule | null =
    /^\/api\/v1\/leave(?:\/|$)/.test(pathname) ? "time_off" :
    /^\/api\/v1\/(?:punches|timecards|exceptions|assignments|payroll-periods|attendance-compliance|employees|overtime|presence)(?:\/|$)/.test(pathname)
      ? "time_tracking" : null;
  if (workforceModule && !isAdmin) {
    try {
      const permission = await readWorkforcePermission(org, user.id, role, workforceModule);
      if (!permission.canView || (opts.mutating && !permission.canEdit))
        return { error: json({ error: "MODULE_PERMISSION_DENIED" }, 403) };
    } catch {
      return { error: json({ error: "PERMISSION_CHECK_UNAVAILABLE" }, 503) };
    }
  }
  return { admin: createAdminSupabase(), userId: user.id, org, role, employeeId: (ctx as { employee_id?: string | null }).employee_id ?? null, isManager, isAdmin };
}

/** Lectura acotada de JSON (evita cuerpos gigantes en lotes offline). */
export async function readJson(req: Request, maxBytes: number): Promise<Record<string, unknown> | null> {
  const text = await req.text();
  if (text.length > maxBytes) return null;
  try { const v = text ? JSON.parse(text) : {}; return v && typeof v === "object" && !Array.isArray(v) ? v : null; } catch { return null; }
}

export async function audit(admin: Admin, row: { organization_id: string; entity: string; entity_id: string; action: string; actor_id: string | null; previous_value_json?: unknown; new_value_json?: unknown; reason_code?: string | null; comment?: string | null }) {
  const { error } = await admin.from("tt_punch_audit_logs").insert(row);
  if (error) throw new Error(`AUDIT_FAILED:${error.message}`);
}

// ---------------- Contexto del empleado ----------------
const GROUP_COLUMNS: Record<keyof AttendancePolicy, string> = {
  workSchedule: "work_schedule_rules", punchWindow: "punch_window_rules", gracePeriod: "grace_period_rules", rounding: "rounding_rules",
  breakMeal: "break_meal_rules", overtime: "overtime_rules", shiftDifferential: "shift_differential_rules", compTimeBank: "comp_time_bank_rules",
  exceptions: "exception_rules", verification: "verification_rules", restPeriod: "rest_period_rules",
};
const ASSIGNMENT_SELECT = `level,priority,effective_from,effective_to,tt_attendance_policies!inner(id,base_preset,holiday_calendar_id,active,${Object.values(GROUP_COLUMNS).join(",")})`;
export type EmployeeContext = {
  employee: { id: string; organization_id: string; user_id: string | null; employee_number: string; branch_id: string | null; department_id: string | null; union_id: string | null; timezone: string | null; currency: string | null; pay_type: string; hourly_rate_cents: number | null; overtime_destination: "PAY" | "COMP_BANK"; active: boolean; hired_on: string | null; terminated_on: string | null };
  timezone: string; currency: string; weekStartsOn: number; policy: AttendancePolicy; policyTrace: string[]; holidayCalendarId: string | null; geofences: Geofence[];
};

export async function loadEmployeeContext(admin: Admin, org: string, employeeId: string, onDate: string): Promise<EmployeeContext | null> {
  const { data: employee } = await admin.from("tt_employees").select("id,organization_id,user_id,employee_number,branch_id,department_id,union_id,timezone,currency,pay_type,hourly_rate_cents,overtime_destination,active,hired_on,terminated_on").eq("organization_id", org).eq("id", employeeId).maybeSingle();
  if (!employee || !employee.active) return null;
  // Fuente contractual antes que el campo legacy hired_on; también cubre contratos
  // creados antes que la vinculación del empleado a Time Tracking.
  const employment=await readEmploymentGuard(admin,org,employee);
  if(!employment.covers(onDate))return null;
  const [{ data: settings }, { data: branch }] = await Promise.all([
    admin.from("tt_organization_settings").select("default_timezone,currency,week_starts_on").eq("organization_id", org).maybeSingle(),
    employee.branch_id ? admin.from("tt_branches").select("timezone,currency").eq("id", employee.branch_id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const tzCandidates = [employee.timezone, branch?.timezone, settings?.default_timezone, "America/Mexico_City"];
  const timezone = tzCandidates.find(isValidTimeZone) as string;
  const targets = [`level.eq.ORGANIZATION`, employee.branch_id && `branch_id.eq.${employee.branch_id}`, employee.department_id && `department_id.eq.${employee.department_id}`, employee.union_id && `union_id.eq.${employee.union_id}`, `employee_id.eq.${employee.id}`].filter(Boolean).join(",");
  const { data: rows, error } = await admin.from("tt_policy_assignments")
    .select(ASSIGNMENT_SELECT as string)
    .eq("organization_id", org).or(targets).lte("effective_from", onDate).or(`effective_to.is.null,effective_to.gte.${onDate}`);
  if (error) throw new Error(`POLICY_LOAD_FAILED:${error.message}`);
  const assignments: PolicyAssignment[] = [];
  let holidayCalendarId: string | null = null, calendarLevel = -1;
  const LEVELS: PolicyLevel[] = ["ORGANIZATION", "BRANCH", "DEPARTMENT", "UNION", "EMPLOYEE"];
  for (const r of (rows ?? []) as unknown as Record<string, unknown>[]) {
    const p = (Array.isArray(r.tt_attendance_policies) ? r.tt_attendance_policies[0] : r.tt_attendance_policies) as Record<string, unknown> | undefined;
    if (!p || p.active !== true) continue;
    const patch: PolicyPatch = {};
    for (const [g, col] of Object.entries(GROUP_COLUMNS)) { const v = p[col]; if (v && typeof v === "object" && Object.keys(v).length) (patch as Record<string, unknown>)[g] = v; }
    assignments.push({ level: r.level as PolicyLevel, priority: r.priority as number, base: (p.base_preset as PolicyAssignment["base"]) ?? null, patch });
    const lvl = LEVELS.indexOf(r.level as PolicyLevel);
    if (p.holiday_calendar_id && lvl >= calendarLevel) { holidayCalendarId = p.holiday_calendar_id as string; calendarLevel = lvl; }
  }
  const { policy: configuredPolicy, trace } = resolvePolicy(assignments);
  const policy = effectiveMexicanPolicy(configuredPolicy, onDate);
  if (policy.overtime.regime === "MX_LFT") trace.push("mx-legal-effective:" + onDate);
  const errors = validatePolicy(policy);
  if (errors.length) throw new Error(`POLICY_INVALID:${errors.slice(0, 5).join(";")}`);
  holidayCalendarId = policy.shiftDifferential.holidayCalendarId ?? holidayCalendarId;
  const { data: fences } = employee.branch_id ? await admin.from("tt_geofences").select("id,kind,center_lat,center_lng,radius_meters,polygon_geojson,wifi_bssids,ip_cidrs").eq("organization_id", org).eq("branch_id", employee.branch_id).eq("active", true) : { data: [] };
  const geofences: Geofence[] = (fences ?? []).map(f => f.kind === "CIRCLE"
    ? { id: f.id, kind: "CIRCLE" as const, center: { lat: f.center_lat, lng: f.center_lng }, radiusMeters: f.radius_meters, wifiBssids: f.wifi_bssids, ipCidrs: f.ip_cidrs }
    : { id: f.id, kind: "POLYGON" as const, polygon: (f.polygon_geojson?.coordinates?.[0] ?? []) as [number, number][], wifiBssids: f.wifi_bssids, ipCidrs: f.ip_cidrs });
  return { employee, timezone, currency: employee.currency ?? branch?.currency ?? settings?.currency ?? "MXN", weekStartsOn: settings?.week_starts_on ?? 1, policy, policyTrace: trace, holidayCalendarId, geofences };
}

/** Turno programado que contiene `atIso` (con margen de la ventana de entrada anticipada). */
export async function findShift(admin: Admin, employeeId: string, atIso: string, earlyMins: number): Promise<ScheduledShift | null> {
  const at = Date.parse(atIso);
  const from = new Date(at - 24 * 3600_000).toISOString(), to = new Date(at + (earlyMins + 1) * 60_000).toISOString();
  const { data } = await admin.from("tt_shifts_scheduled").select("id,start_utc,end_utc,expected_break_minutes,is_critical,branch_id,role").eq("employee_id", employeeId).in("status", ["SCHEDULED", "COVERED"]).gte("end_utc", from).lte("start_utc", to).order("start_utc", { ascending: false }).limit(5);
  const s = (data ?? []).find(x => Date.parse(x.start_utc) - earlyMins * 60_000 <= at && Date.parse(x.end_utc) >= at) ?? (data ?? [])[0];
  return s ? { id: s.id, startUtc: s.start_utc, endUtc: s.end_utc, expectedBreakMinutes: s.expected_break_minutes, isCritical: s.is_critical, branchId: s.branch_id, role: s.role } : null;
}

const addDays = (date: string, d: number) => new Date(Date.parse(`${date}T00:00:00Z`) + d * 86_400_000).toISOString().slice(0, 10);
export function weekStartOf(dateLocal: string, weekStartsOn: number) {
  const wd = new Date(`${dateLocal}T00:00:00Z`).getUTCDay();
  return addDays(dateLocal, -((wd - weekStartsOn + 7) % 7));
}

export async function loadWeekToDate(admin: Admin, employeeId: string, workDate: string, weekStartsOn: number, excludeSessionId: string): Promise<WeekToDate> {
  const { data } = await admin.from("tt_calculated_timecards").select("id,worked_minutes,overtime_minutes,work_session_id,tt_timecard_pay_buckets(bucket,minutes)")
    .eq("employee_id", employeeId).gte("work_date_local", weekStartOf(workDate, weekStartsOn)).lt("work_date_local", workDate).neq("work_session_id", excludeSessionId);
  const w: WeekToDate = { workedMinutes: 0, overtimeMinutes: 0, doubleMinutesUsed: 0, daysWithOvertime: 0 };
  for (const t of data ?? []) {
    w.workedMinutes += t.worked_minutes; w.overtimeMinutes += t.overtime_minutes; if (t.overtime_minutes > 0) w.daysWithOvertime++;
    for (const b of (t.tt_timecard_pay_buckets ?? []) as { bucket: string; minutes: number }[]) if (b.bucket === "OVERTIME_200") w.doubleMinutesUsed += b.minutes;
  }
  return w;
}

export async function periodFor(admin: Admin, org: string, branchId: string | null, dateLocal: string): Promise<{ id: string; status: string } | null> {
  const { data } = await admin.from("tt_payroll_periods").select("id,status,branch_id").eq("organization_id", org).lte("starts_on", dateLocal).gte("ends_on", dateLocal);
  const rows = data ?? [];
  return rows.find(p => p.branch_id && p.branch_id === branchId) ?? rows.find(p => !p.branch_id) ?? null;
}

type PunchRow = Record<string, unknown> & { id: string; client_punch_id: string; punch_type: RawPunch["type"]; recorded_at_utc: string; received_at_utc: string };
export const rowToPunch = (r: PunchRow): RawPunch => ({
  id: r.id, clientPunchId: r.client_punch_id, type: r.punch_type, recordedAtUtc: r.recorded_at_utc, receivedAtUtc: r.received_at_utc,
  timezoneOffsetMinutes: r.timezone_offset_minutes as number, ianaTimezone: r.iana_timezone as string,
  breakKind: (r.break_kind as RawPunch["breakKind"]) ?? undefined, breakCode: (r.break_code as string) ?? undefined,
  projectId: r.project_id as string | null, taskId: r.task_id as string | null, costCenterId: r.cost_center_id as string | null, isBillable: (r.is_billable as boolean) ?? false,
  isOfflineSync: r.is_offline_sync as boolean, attestation: (r.attestation_responses_json as RawPunch["attestation"]) ?? null, flags: (r.flags as RawPunch["flags"]) ?? [],
});

/** Reconstruye el estado de la sesión a partir de sus marcas aceptadas (fuente de verdad: tt_time_punches_raw). */
export function sessionProjection(punches: RawPunch[]) {
  const sorted = [...punches].sort((a, b) => Date.parse(a.recordedAtUtc) - Date.parse(b.recordedAtUtc));
  const { state } = replay("OUT_OF_SHIFT", sorted.map(p => ({ type: p.type, breakKind: p.breakKind })));
  const last = sorted[sorted.length - 1];
  const cin = sorted.find(p => p.type === "CLOCK_IN"), cout = sorted.find(p => p.type === "CLOCK_OUT");
  const lastBreak = [...sorted].reverse().find(p => p.type === "BREAK_START");
  const segStart = [...sorted].reverse().find(p => p.type !== "JOB_SWITCH");
  const lastJob = [...sorted].reverse().find(p => p.type === "JOB_SWITCH" || p.type === "CLOCK_IN");
  return {
    state: state as SessionState,
    clock_in_utc: cin?.recordedAtUtc ?? null, clock_out_utc: cout?.recordedAtUtc ?? null,
    current_segment_start_utc: segStart?.recordedAtUtc ?? null,
    current_break_code: state === "ON_BREAK" || state === "ON_MEAL" ? lastBreak?.breakCode ?? null : null,
    current_project_id: lastJob?.projectId ?? null,
    meal_codes_taken: [...new Set(sorted.filter(p => p.type === "BREAK_START" && p.breakKind === "UNPAID_MEAL").map(p => p.breakCode ?? "MEAL"))],
    last_punch_at_utc: last?.recordedAtUtc ?? null,
  };
}

// ---------------- Cálculo y persistencia ----------------
export type CalcOutcome = { status: "CALCULATED" | "PROVISIONAL" | "RETROACTIVE"; result: CalcResult; timecardId: string | null; retroactiveAdjustments: number };

export async function calculateAndPersist(admin: Admin, org: string, sessionId: string, actorId: string | null, nowIso = new Date().toISOString()): Promise<CalcOutcome> {
  const { data: session } = await admin.from("tt_work_sessions").select("id,employee_id,scheduled_shift_id,period_id,state,clock_in_utc").eq("organization_id", org).eq("id", sessionId).maybeSingle();
  if (!session) throw new Error("SESSION_NOT_FOUND");
  const { data: rows, error: pe } = await admin.from("tt_time_punches_raw").select("*").eq("work_session_id", sessionId).eq("verdict", "ACCEPTED").order("recorded_at_utc");
  if (pe) throw new Error(`PUNCHES_LOAD_FAILED:${pe.message}`);
  const punches = (rows ?? []).map(r => rowToPunch(r as PunchRow));
  const anchor = session.clock_in_utc ?? punches[0]?.recordedAtUtc ?? nowIso;
  const ctx0 = await loadEmployeeContext(admin, org, session.employee_id, new Date(anchor).toISOString().slice(0, 10));
  if (!ctx0) throw new Error("EMPLOYEE_INACTIVE");
  const workDate = localParts(Date.parse(anchor), ctx0.timezone).date;
  const ctx = workDate === new Date(anchor).toISOString().slice(0, 10) ? ctx0 : (await loadEmployeeContext(admin, org, session.employee_id, workDate)) ?? ctx0;
  const policy = structuredClone(ctx.policy);

  let shift: ScheduledShift | null = null;
  if (session.scheduled_shift_id) {
    const { data: s } = await admin.from("tt_shifts_scheduled").select("id,start_utc,end_utc,expected_break_minutes,is_critical,branch_id,role").eq("id", session.scheduled_shift_id).maybeSingle();
    if (s) shift = { id: s.id, startUtc: s.start_utc, endUtc: s.end_utc, expectedBreakMinutes: s.expected_break_minutes, isCritical: s.is_critical, branchId: s.branch_id, role: s.role };
  }
  // Resoluciones del supervisor sobre tiempo extra no preaprobado se respetan en recálculos.
  const { data: otRes } = await admin.from("tt_attendance_exceptions").select("resolution,detail").eq("work_session_id", sessionId).eq("exception_type", "UNAPPROVED_OVERTIME").neq("resolution", "PENDING");
  let preApproved = 0;
  for (const x of otRes ?? []) {
    const m = Number((x.detail as { unapprovedMinutes?: number })?.unapprovedMinutes ?? 0);
    if (x.resolution === "APPROVED_PAID") preApproved += m;
    else if (x.resolution === "APPROVED_UNPAID" || x.resolution === "REJECTED") policy.overtime.unapprovedBehavior = "CAP_AT_SCHEDULED";
  }
  // Approved overtime requests are authorization budgets, never attendance evidence.
  // Do not double count minutes already consumed by a separate card on the same day.
  const [{ data: approvedOvertime, error: approvedError }, { data: existingDayCards, error: spentError }] = await Promise.all([
    admin.from("tt_overtime_requests").select("requested_minutes")
      .eq("organization_id",org).eq("employee_id",session.employee_id)
      .eq("work_date_local",workDate).eq("status","APPROVED"),
    admin.from("tt_calculated_timecards").select("overtime_minutes")
      .eq("organization_id",org).eq("employee_id",session.employee_id)
      .eq("work_date_local",workDate).neq("work_session_id",sessionId),
  ]);
  if (approvedError || spentError) throw new Error("OVERTIME_PREAPPROVAL_UNAVAILABLE");
  const authorizedMinutes = (approvedOvertime ?? []).reduce((sum,row)=>sum+Math.max(0,Number(row.requested_minutes)),0);
  const consumedMinutes = (existingDayCards ?? []).reduce((sum,row)=>sum+Math.max(0,Number(row.overtime_minutes)),0);
  preApproved = Math.max(preApproved, Math.max(0,authorizedMinutes-consumedMinutes));
  const [{ data: holidays }, week, { data: prev }, { data: bank }] = await Promise.all([
    ctx.holidayCalendarId ? admin.from("tt_holidays").select("holiday_date").eq("calendar_id", ctx.holidayCalendarId).gte("holiday_date", addDays(workDate, -1)).lte("holiday_date", addDays(workDate, 2)) : Promise.resolve({ data: [] as { holiday_date: string }[] }),
    loadWeekToDate(admin, session.employee_id, workDate, ctx.weekStartsOn, sessionId),
    admin.from("tt_work_sessions").select("clock_out_utc").eq("employee_id", session.employee_id).lt("clock_out_utc", anchor).not("clock_out_utc", "is", null).order("clock_out_utc", { ascending: false }).limit(1),
    admin.from("tt_comp_time_ledger").select("delta_minutes").eq("employee_id", session.employee_id),
  ]);
  const approvedLeaveIntervals=await loadApprovedPartialLeaveIntervals(
    admin,org,session.employee_id,session.scheduled_shift_id
  );
  const result = calculateDailyTimecard({
    employeeId: session.employee_id, sessionId, timezone: ctx.timezone, punches, shift, policy, approvedLeaveIntervals,
    holidays: (holidays ?? []).map(h => h.holiday_date), weekToDate: week,
    overtimePreApprovedMinutes: preApproved, overtimeDestination: ctx.employee.overtime_destination,
    compBankBalanceMinutes: (bank ?? []).reduce((s, r) => s + r.delta_minutes, 0),
    previousClockOutUtc: prev?.[0]?.clock_out_utc ?? null,
    hourlyRateCents: ctx.employee.hourly_rate_cents, nowUtc: nowIso,
  });
  if (result.finalState !== "COMPLETED" && result.finalState !== "AUTO_CLOSED_ANOMALY") return { status: "PROVISIONAL", result, timecardId: null, retroactiveAdjustments: 0 };

  const period = session.period_id ? (await admin.from("tt_payroll_periods").select("id,status,ends_on,branch_id").eq("id", session.period_id).maybeSingle()).data : null;
  const { data: existing } = await admin.from("tt_calculated_timecards").select("id,revision,tt_timecard_pay_buckets(bucket,minutes,amount_cents)").eq("work_session_id", sessionId).maybeSingle();

  // Un periodo firmado por supervisor no admite recálculo ordinario. Solo una
  // retirada explícita de aprobación permite volver a calcular la tarjeta.
  // Periodos LOCKED/EXPORTED se tratan aparte, como ajustes retroactivos.
  if(period&&period.status!=="LOCKED"&&period.status!=="EXPORTED"){
    const {data:signoff,error:signoffError}=await admin.from("tt_employee_period_signoffs")
      .select("status").eq("organization_id",org).eq("period_id",period.id)
      .eq("employee_id",session.employee_id).maybeSingle();
    if(signoffError)throw Error("TIMESHEET_SIGNOFF_UNAVAILABLE");
    if(signoff?.status==="SUPERVISOR_APPROVED")
      throw Error("TIMESHEET_APPROVED_REQUIRES_REJECTION");
  }

  // Periodo congelado: no se toca la tarjeta; la diferencia se envía al siguiente periodo abierto.
  if (period && (period.status === "LOCKED" || period.status === "EXPORTED")) {
    const before = new Map<string, { minutes: number; amount: number | null }>();
    for (const b of (existing?.tt_timecard_pay_buckets ?? []) as { bucket: string; minutes: number; amount_cents: number | null }[]) {
      const cur = before.get(b.bucket) ?? { minutes: 0, amount: 0 }; cur.minutes += b.minutes; cur.amount = cur.amount === null || b.amount_cents === null ? null : cur.amount + b.amount_cents; before.set(b.bucket, cur);
    }
    const after = new Map<string, { minutes: number; amount: number | null }>();
    for (const b of result.buckets) { const cur = after.get(b.bucket) ?? { minutes: 0, amount: 0 }; cur.minutes += b.minutes; cur.amount = cur.amount === null || b.amountCents === null ? null : cur.amount + b.amountCents; after.set(b.bucket, cur); }
    const { data: next } = await admin.from("tt_payroll_periods").select("id").eq("organization_id", org).eq("status", "OPEN").gt("starts_on", period.ends_on).order("starts_on").limit(1);
    const adjustments = [];
    for (const bucket of new Set([...before.keys(), ...after.keys()])) {
      const a = after.get(bucket) ?? { minutes: 0, amount: 0 }, b = before.get(bucket) ?? { minutes: 0, amount: 0 };
      const dm = a.minutes - b.minutes;
      if (dm === 0) continue; // delta_minutes<>0 por constraint; un cambio solo de monto se audita, no se ajusta
      adjustments.push({ organization_id: org, original_period_id: period.id, target_period_id: next?.[0]?.id ?? null, employee_id: session.employee_id, timecard_id: existing?.id ?? null, bucket, delta_minutes: dm, delta_amount_cents: a.amount === null || b.amount === null ? null : a.amount - b.amount, reason: "Recálculo de sesión en periodo cerrado", created_by: actorId });
    }
    if (adjustments.length) { const { error } = await admin.from("tt_retroactive_adjustments").insert(adjustments); if (error) throw new Error(`RETRO_FAILED:${error.message}`); }
    await audit(admin, { organization_id: org, entity: "TIMECARD", entity_id: existing?.id ?? sessionId, action: "RETROACTIVE_ADJUSTMENT", actor_id: actorId, new_value_json: { adjustments: adjustments.length, targetPeriodId: next?.[0]?.id ?? null } });
    await persistExceptions(admin, org, session.employee_id, sessionId, existing?.id ?? null, result);
    return { status: "RETROACTIVE", result, timecardId: existing?.id ?? null, retroactiveAdjustments: adjustments.length };
  }

  // Presence Shield: recalculations must not erase unresolved offline evidence.
  // A review marked CONFIRMED is not proof of GPS presence; it only resolves
  // whether the employer accepts the time entry as an exception.
  const {data:presencePunched,error:presencePunchedError}=await admin.from("tt_time_punches_raw")
    .select("client_punch_id")
    .eq("organization_id",org).eq("employee_id",session.employee_id)
    .eq("work_session_id",sessionId).in("punch_type",["CLOCK_IN","CLOCK_OUT"]).eq("verdict","ACCEPTED")
    .limit(100);
  if(presencePunchedError)throw new Error("PRESENCE_PUNCH_LOOKUP_UNAVAILABLE");
  const presencePunchIds=[...new Set((presencePunched??[]).map(x=>x.client_punch_id))];
  const {data:presenceRows,error:presenceRowsError}=presencePunchIds.length?
    await admin.from("tt_presence_shield_evidence")
      .select("result,review_status").eq("organization_id",org)
      .eq("employee_id",session.employee_id).in("client_punch_id",presencePunchIds)
      .limit(100):
    {data:[] as {result:string;review_status:string}[],error:null};
  if(presenceRowsError)throw new Error("PRESENCE_EVIDENCE_LOOKUP_UNAVAILABLE");
  const unresolvedPresence=(presenceRows??[]).some(p=>
    p.result==="PROVISIONAL"&&p.review_status!=="CONFIRMED");
  const needsReview = result.exceptions.some(e => e.blocksAutoApproval)||unresolvedPresence;
  const card = {
    organization_id: org, employee_id: session.employee_id, work_session_id: sessionId, period_id: session.period_id, work_date_local: result.workDateLocal, day_type: result.dayType,
    effective_start_utc: result.effectiveStartUtc, effective_end_utc: result.effectiveEndUtc, worked_minutes: result.workedMinutes, regular_minutes: result.regularMinutes,
    overtime_minutes: result.overtimeMinutes, comp_time_accrued_minutes: result.compTimeAccruedMinutes, total_amount_cents: result.totalAmountCents, currency: ctx.currency,
    status: needsReview ? "NEEDS_REVIEW" : "CALCULATED", policy_snapshot: { policy, trace: ctx.policyTrace }, engine_version: ENGINE_VERSION, trace: result.trace,
    revision: (existing?.revision ?? 0) + 1, calculated_at: nowIso, approved_by: null, approved_at: null,
  };
  const { data: saved, error: ce } = await admin.from("tt_calculated_timecards").upsert(card, { onConflict: "work_session_id" }).select("id").single();
  if (ce || !saved) throw new Error(`TIMECARD_SAVE_FAILED:${ce?.message}`);
  const tcId = saved.id as string;
  await admin.from("tt_timecard_pay_buckets").delete().eq("timecard_id", tcId);
  await admin.from("tt_project_time_allocations").delete().eq("timecard_id", tcId);
  if (result.buckets.length) { const { error } = await admin.from("tt_timecard_pay_buckets").insert(result.buckets.map(b => ({ organization_id: org, timecard_id: tcId, bucket: b.bucket, minutes: b.minutes, multiplier: b.multiplier, amount_cents: b.amountCents, project_id: b.projectId ?? null }))); if (error) throw new Error(`BUCKETS_SAVE_FAILED:${error.message}`); }
  if (result.allocations.length) {
    const rate = ctx.employee.hourly_rate_cents;
    const { error } = await admin.from("tt_project_time_allocations").insert(result.allocations.map(a => ({ organization_id: org, timecard_id: tcId, project_id: a.projectId, task_id: a.taskId, cost_center_id: a.costCenterId, is_billable: a.isBillable, minutes: a.minutes, hourly_rate_cents: rate, amount_cents: rate === null ? null : Math.round((rate * a.minutes) / 60) })));
    if (error) throw new Error(`ALLOCATIONS_SAVE_FAILED:${error.message}`);
  }
  // Banco de horas: una acumulación por tarjeta (se reemplaza en recálculos).
  await admin.from("tt_comp_time_ledger").delete().eq("timecard_id", tcId).eq("reason", "ACCRUAL");
  if (result.compTimeAccruedMinutes > 0) {
    const expiry = policy.compTimeBank.expiryDays > 0 ? addDays(result.workDateLocal, policy.compTimeBank.expiryDays) : null;
    await admin.from("tt_comp_time_ledger").insert({ organization_id: org, employee_id: session.employee_id, timecard_id: tcId, delta_minutes: result.compTimeAccruedMinutes, reason: "ACCRUAL", expires_on: expiry });
  }
  await persistExceptions(admin, org, session.employee_id, sessionId, tcId, result);
  const sessUpdate: Record<string, unknown> = { requires_review: needsReview, work_date_local: result.workDateLocal };
  if (result.finalState === "AUTO_CLOSED_ANOMALY") { sessUpdate.state = "AUTO_CLOSED_ANOMALY"; sessUpdate.clock_out_utc = result.effectiveEndUtc; }
  await admin.from("tt_work_sessions").update(sessUpdate).eq("id", sessionId);
  await audit(admin, { organization_id: org, entity: "TIMECARD", entity_id: tcId, action: existing ? "RECALCULATED" : "CALCULATED", actor_id: actorId, new_value_json: { workedMinutes: result.workedMinutes, overtimeMinutes: result.overtimeMinutes, exceptions: result.exceptions.length, revision: card.revision, engine: ENGINE_VERSION } });
  return { status: "CALCULATED", result, timecardId: tcId, retroactiveAdjustments: 0 };
}

async function persistExceptions(admin: Admin, org: string, employeeId: string, sessionId: string, timecardId: string | null, result: CalcResult) {
  if (result.exceptions.length) {
    // Idempotente: (sesión, tipo, instante) es único; las ya resueltas conservan su resolución.
    const { error } = await admin.from("tt_attendance_exceptions").upsert(result.exceptions.map(e => ({ organization_id: org, employee_id: employeeId, work_session_id: sessionId, timecard_id: timecardId, exception_type: e.type, severity: e.severity, occurred_at_utc: e.occurredAtUtc, detail: e.detail, blocks_auto_approval: e.blocksAutoApproval ?? false })), { onConflict: "work_session_id,exception_type,occurred_at_utc", ignoreDuplicates: true });
    if (error) throw new Error(`EXCEPTIONS_SAVE_FAILED:${error.message}`);
  }
  const att = result.exceptions.find(e => e.type === "ATTESTATION_ALERT");
  if (att) {
    // Atestación con alerta: ticket prioritario para RR. HH. y bloqueo del cierre automático sin revisión.
    await admin.from("tt_hr_tickets").upsert({ organization_id: org, employee_id: employeeId, work_session_id: sessionId, priority: att.severity === "CRITICAL" ? "URGENT" : "HIGH", category: "ATTESTATION", reasons: (att.detail.reasons as string[]) ?? [], detail: att.detail }, { onConflict: "work_session_id,category", ignoreDuplicates: true });
    await admin.from("tt_work_sessions").update({ hr_review_blocked: true, requires_review: true }).eq("id", sessionId);
  }
  if (result.exceptions.some(e => e.type === "CLOCK_TAMPERING" || e.type === "BIOMETRIC_MISMATCH")) {
    await admin.from("tt_hr_tickets").upsert({ organization_id: org, employee_id: employeeId, work_session_id: sessionId, priority: "HIGH", category: "FRAUD_SIGNAL", reasons: result.exceptions.filter(e => e.type === "CLOCK_TAMPERING" || e.type === "BIOMETRIC_MISMATCH").map(e => e.type), detail: {} }, { onConflict: "work_session_id,category", ignoreDuplicates: true });
  }
}

/** Autorización de llamadas internas (cron/worker): Authorization: Bearer $CRON_SECRET, comparación en tiempo constante. */
export function isInternalCall(req: Request) {
  const secret = process.env.CRON_SECRET;
  const got = req.headers.get("authorization") ?? "";
  if (!secret || secret.length < 16) return false;
  const a = Buffer.from(sha256(got)), b = Buffer.from(sha256(`Bearer ${secret}`));
  return timingSafeEqual(a, b);
}

const RESOLUTIONS = ["APPROVED_PAID", "APPROVED_UNPAID", "REJECTED", "EXCUSED"] as const;
/** Resolución individual o en lote por un supervisor. No puede resolver anomalías propias. Recalcula las sesiones afectadas. */
export async function resolveExceptions(a: TtActor, ids: unknown, resolution: unknown, comment: unknown) {
  if (!Array.isArray(ids) || ids.length === 0 || ids.length > 200 || !ids.every(isUuid)) return json({ error: "INVALID_IDS" }, 400);
  if (!RESOLUTIONS.includes(resolution as never)) return json({ error: "INVALID_RESOLUTION" }, 400);
  if (comment !== undefined && comment !== null && (typeof comment !== "string" || comment.length > 2000)) return json({ error: "INVALID_COMMENT" }, 400);
  if ((resolution === "REJECTED" || resolution === "APPROVED_UNPAID") && (typeof comment !== "string" || comment.trim().length < 5)) return json({ error: "COMMENT_REQUIRED" }, 400);
  const { data: rows } = await a.admin.from("tt_attendance_exceptions").select("id,employee_id,work_session_id,resolution,exception_type").eq("organization_id", a.org).in("id", ids as string[]);
  const found = new Map((rows ?? []).map(r => [r.id, r]));
  const results: { id: string; status: "RESOLVED" | "NOT_FOUND" | "ALREADY_RESOLVED" | "SELF_REVIEW_FORBIDDEN" }[] = [];
  const sessions = new Set<string>();
  for (const id of ids as string[]) {
    const r = found.get(id);
    if (!r) { results.push({ id, status: "NOT_FOUND" }); continue; }
    if (r.employee_id === a.employeeId) { results.push({ id, status: "SELF_REVIEW_FORBIDDEN" }); continue; }
    if (r.resolution !== "PENDING") { results.push({ id, status: "ALREADY_RESOLVED" }); continue; }
    const at = new Date().toISOString();
    const { data: upd } = await a.admin.from("tt_attendance_exceptions").update({ resolution, resolved_by: a.userId, resolved_at: at, resolution_comment: comment ?? null }).eq("id", id).eq("resolution", "PENDING").select("id");
    if (!upd?.length) { results.push({ id, status: "ALREADY_RESOLVED" }); continue; }
    await audit(a.admin, { organization_id: a.org, entity: "EXCEPTION", entity_id: id, action: "RESOLVE", actor_id: a.userId, previous_value_json: { resolution: "PENDING" }, new_value_json: { resolution }, comment: (comment as string) ?? null });
    if (r.work_session_id && r.exception_type === "UNAPPROVED_OVERTIME") sessions.add(r.work_session_id);
    results.push({ id, status: "RESOLVED" });
  }
  const recalculated = [];
  for (const s of sessions) { try { recalculated.push({ sessionId: s, status: (await calculateAndPersist(a.admin, a.org, s, a.userId)).status }); } catch (e) { recalculated.push({ sessionId: s, status: "FAILED", error: (e as Error).message.split(":")[0] }); } }
  return json({ results, recalculated });
}
