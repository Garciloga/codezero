import { createAdminSupabase } from "../../../../lib/admin";
import { detectCriticalNoShows, rankCoverageCandidates } from "../../../../lib/time-tracking/proactive";
import { calculateAndPersist, isInternalCall, json, loadEmployeeContext, loadWeekToDate } from "../../../../lib/time-tracking/server";
import { localParts } from "../../../../lib/time-tracking/time";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * Worker de Time Tracking (Authorization: Bearer $CRON_SECRET). Pensado para correr cada 5 minutos con un
 * programador externo (Supabase pg_cron + pg_net o similar): el cron de Vercel del proyecto es diario.
 * 1) Retardos críticos: turnos is_critical sin CLOCK_IN tras `critical_no_show_minutes` → turno abierto
 *    (idempotente por turno de origen) y oferta automática a empleados elegibles que no excedan su límite
 *    semanal de horas extra, sin traslapes y con descanso suficiente.
 * 2) Auto-cierre: sesiones abiertas más de exceptions.autoClockOutAfterHours → cálculo con anomalía.
 */
export async function GET(req: Request) {
  if (!isInternalCall(req)) return json({ error: "UNAUTHORIZED" }, 401);
  const admin = createAdminSupabase(), now = new Date().toISOString();
  const { data: orgs } = await admin.from("organization_module_entitlements").select("organization_id").eq("entitlement_key", "time_tracking").eq("active", true).gt("valid_until", now);
  const report = { organizations: 0, openShiftsCreated: 0, offers: 0, autoClosed: 0, errors: [] as string[] };
  for (const { organization_id: org } of orgs ?? []) {
    report.organizations++;
    try {
      const { data: settings } = await admin.from("tt_organization_settings").select("critical_no_show_minutes").eq("organization_id", org).maybeSingle();
      const threshold = settings?.critical_no_show_minutes ?? 15;
      const since = new Date(Date.now() - 12 * 3600_000).toISOString();
      const { data: shifts } = await admin.from("tt_shifts_scheduled").select("id,employee_id,branch_id,role,start_utc,end_utc,expected_break_minutes,is_critical").eq("organization_id", org).eq("status", "SCHEDULED").eq("is_critical", true).gte("start_utc", since).lte("start_utc", now);
      const ids = (shifts ?? []).map(s => s.id);
      const { data: started } = ids.length ? await admin.from("tt_work_sessions").select("scheduled_shift_id").in("scheduled_shift_id", ids) : { data: [] };
      const withSession = new Set((started ?? []).map(s => s.scheduled_shift_id));
      const noShows = detectCriticalNoShows((shifts ?? []).map(s => ({ shiftId: s.id, employeeId: s.employee_id, startUtc: s.start_utc, isCritical: s.is_critical, hasClockIn: withSession.has(s.id) })), now, threshold);
      for (const ns of noShows) {
        const s = shifts!.find(x => x.id === ns.shiftId)!;
        const { data: open, error: oe } = await admin.from("tt_open_shifts").insert({ organization_id: org, origin_shift_id: s.id, branch_id: s.branch_id, role: s.role, start_utc: s.start_utc, end_utc: s.end_utc, expected_break_minutes: s.expected_break_minutes, reason: "NO_SHOW", created_by_system: true, offer_expires_at: s.end_utc }).select("id").single();
        if (oe) { if (oe.code !== "23505") report.errors.push(`open_shift:${oe.code}`); continue; } // ya abierto: idempotente
        report.openShiftsCreated++;
        await admin.from("tt_shifts_scheduled").update({ status: "OPEN_FOR_COVERAGE" }).eq("id", s.id).eq("status", "SCHEDULED");
        await admin.from("tt_punch_audit_logs").insert({ organization_id: org, entity: "OPEN_SHIFT", entity_id: open.id, action: "AUTO_OPEN_NO_SHOW", new_value_json: { originShiftId: s.id, minutesLate: ns.minutesLate } });
        const today = now.slice(0, 10);
        const originToday = await loadEmployeeContext(admin, org, s.employee_id, today).catch(() => null);
        if (!originToday) continue;
        // Los topes MX dependen de la fecha local del turno (p. ej. un turno del 1 de enero evaluado el 31 de diciembre).
        const shiftDay = localParts(Date.parse(s.start_utc), originToday.timezone).date;
        const origin = shiftDay === today ? originToday : await loadEmployeeContext(admin, org, s.employee_id, shiftDay).catch(() => null);
        if (!origin) continue;
        const { data: emps } = await admin.from("tt_employees").select("id,branch_id,qualified_roles,available_for_coverage").eq("organization_id", org).eq("active", true).eq("available_for_coverage", true).neq("id", s.employee_id).limit(200);
        const empIds = (emps ?? []).map(e => e.id);
        if (!empIds.length) continue;
        const dayLocal = localParts(Date.parse(s.start_utc), origin.timezone).date;
        const [{ data: sched }, { data: openSessions }, { data: lastOuts }] = await Promise.all([
          admin.from("tt_shifts_scheduled").select("employee_id,start_utc,end_utc").in("employee_id", empIds).in("status", ["SCHEDULED", "COVERED"]).lt("start_utc", new Date(Date.parse(s.end_utc) + 24 * 3600_000).toISOString()).gt("end_utc", new Date(Date.parse(s.start_utc) - 24 * 3600_000).toISOString()),
          admin.from("tt_work_sessions").select("employee_id").in("employee_id", empIds).in("state", ["WORKING", "ON_BREAK", "ON_MEAL"]),
          admin.from("tt_work_sessions").select("employee_id,clock_out_utc").in("employee_id", empIds).not("clock_out_utc", "is", null).gte("clock_out_utc", new Date(Date.parse(s.start_utc) - 48 * 3600_000).toISOString()).lte("clock_out_utc", s.start_utc),
        ]);
        const busy = new Set((openSessions ?? []).map(x => x.employee_id));
        const candidates = [];
        for (const e of emps ?? []) {
          const w = await loadWeekToDate(admin, e.id, dayLocal, origin.weekStartsOn, "00000000-0000-0000-0000-000000000000");
          const lo = (lastOuts ?? []).filter(x => x.employee_id === e.id).map(x => x.clock_out_utc).sort().pop() ?? null;
          candidates.push({ employeeId: e.id, available: !busy.has(e.id), weekWorkedMinutes: w.workedMinutes, weekOvertimeMinutes: w.overtimeMinutes, weekDoubleMinutesUsed: w.doubleMinutesUsed, scheduledIntervals: (sched ?? []).filter(x => x.employee_id === e.id).map(x => ({ startUtc: x.start_utc, endUtc: x.end_utc })), lastClockOutUtc: lo, qualifiedRoles: e.qualified_roles ?? [], branchIds: e.branch_id ? [e.branch_id] : [] });
        }
        // Se usa la política del empleado ausente como referencia de límites legales del puesto.
        const ranked = rankCoverageCandidates({ id: s.id, startUtc: s.start_utc, endUtc: s.end_utc, expectedBreakMinutes: s.expected_break_minutes, branchId: s.branch_id, role: s.role }, candidates, origin.policy);
        const offers = ranked.eligible.slice(0, 10).map((c, i) => ({ organization_id: org, open_shift_id: open.id, employee_id: c.employeeId, status: "OFFERED", projected_overtime_minutes: c.projectedOvertimeMinutes, rank: i + 1 }));
        if (offers.length) { const { error } = await admin.from("tt_open_shift_bids").insert(offers); if (!error) report.offers += offers.length; else report.errors.push(`bids:${error.code}`); }
      }
      // Auto-cierre de sesiones abiertas demasiado tiempo.
      const { data: stale } = await admin.from("tt_work_sessions").select("id,employee_id,clock_in_utc").eq("organization_id", org).in("state", ["WORKING", "ON_BREAK", "ON_MEAL"]).lt("clock_in_utc", new Date(Date.now() - 3600_000).toISOString()).limit(500);
      for (const st of stale ?? []) {
        const out = await calculateAndPersist(admin, org, st.id, null, now).catch((e: Error) => { report.errors.push(`calc:${e.message.split(":")[0]}`); return null; });
        if (out && out.result.finalState === "AUTO_CLOSED_ANOMALY") report.autoClosed++;
      }
    } catch (e) { report.errors.push(`org:${(e as Error).message.split(":")[0]}`); }
  }
  return json(report);
}
