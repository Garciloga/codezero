import { computeShiftStatus } from "../../../../../../lib/time-tracking/proactive";
import { canAccessEmployeeAttendance } from "../../../../../../lib/time-tracking/employee-attendance-access";
import { findShift, isUuid, json, loadEmployeeContext, loadWeekToDate, rowToPunch, ttActor } from "../../../../../../lib/time-tracking/server";
import { calculateDailyTimecard } from "../../../../../../lib/time-tracking/engine";
import {loadApprovedPartialLeaveIntervals,loadApprovedFullDayLeaveOnDate,attendanceWindowForPartialLeave} from "../../../../../../lib/time-tracking/leave-coverage-server";
import {reconcileScheduledShift} from "../../../../../../lib/time-tracking/leave-reconciliation";
import { localParts } from "../../../../../../lib/time-tracking/time";
import type { SessionState } from "../../../../../../lib/time-tracking/types";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * GET /api/v1/employees/{id}/shift-status?organizationId=…  ({id} = "me" para el usuario actual)
 * Estado de la máquina de estados, cronómetro del segmento activo, minutos trabajados hasta ahora,
 * alertas preventivas y reglas aplicables al turno de hoy.
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const org = new URL(req.url).searchParams.get("organizationId");
  const a = await ttActor(req, org, { mutating: false, need: "member", rate: ["tt-status", 600] });
  if ("error" in a) return a.error;
  const employeeId = id === "me" ? a.employeeId : id;
  if (!isUuid(employeeId)) return json({ error: "NOT_FOUND" }, 404);
  if (!(await canAccessEmployeeAttendance(a, employeeId))) return json({ error: "NOT_FOUND" }, 404);
  const now = new Date().toISOString();
  const ctx = await loadEmployeeContext(a.admin, a.org, employeeId, now.slice(0, 10)).catch(() => null);
  if (!ctx) return json({ error: "NOT_FOUND" }, 404);
  const { data: open } = await a.admin.from("tt_work_sessions").select("id,state,clock_in_utc,current_segment_start_utc,current_break_code,meal_codes_taken,scheduled_shift_id").eq("organization_id", a.org).eq("employee_id", employeeId).in("state", ["WORKING", "ON_BREAK", "ON_MEAL"]).maybeSingle();
  const shift = await findShift(a.admin, employeeId, now, ctx.policy.punchWindow.earlyClockInLimitMins);
  const today = localParts(Date.parse(now), ctx.timezone).date;
  const week = await loadWeekToDate(a.admin, employeeId, today, ctx.weekStartsOn, open?.id ?? "00000000-0000-0000-0000-000000000000");
  let approvedLeaveIntervals: Awaited<ReturnType<typeof loadApprovedPartialLeaveIntervals>>;
  let approvedFullDayLeave = false;
  let attendanceShift: typeof shift;
  try {
    approvedLeaveIntervals = await loadApprovedPartialLeaveIntervals(a.admin,a.org,employeeId,shift?.id??null);
    if (shift) {
      // Overnight shifts are anchored to their local start date.
      const shiftLocalDate = localParts(Date.parse(shift.startUtc),ctx.timezone).date;
      approvedFullDayLeave = await loadApprovedFullDayLeaveOnDate(a.admin,a.org,employeeId,shiftLocalDate);
    }
    attendanceShift = approvedFullDayLeave ? null : attendanceWindowForPartialLeave(shift,approvedLeaveIntervals);
  } catch {
    // Do not emit unjustified late/no-show alerts while coverage evidence is unavailable.
    return json({ error: "LEAVE_COVERAGE_UNAVAILABLE" }, 503);
  }
  let leaveReconciliation=null;
  if(shift&&approvedLeaveIntervals.length){
   const {data:sessions,error:sessionErr}=await a.admin.from("tt_work_sessions")
    .select("id,clock_in_utc,clock_out_utc,state").eq("organization_id",a.org)
    .eq("employee_id",employeeId).eq("scheduled_shift_id",shift.id)
    .order("created_at",{ascending:true}).limit(100);
   if(sessionErr||(sessions??[]).length===100)return json({error:"LEAVE_RECONCILIATION_UNAVAILABLE"},503);
   try{
    leaveReconciliation=reconcileScheduledShift({
      shift:{startUtc:shift.startUtc,endUtc:shift.endUtc,
        expectedBreakMinutes:shift.expectedBreakMinutes},
      approvedLeaves:approvedLeaveIntervals,
      sessions:(sessions??[]).map(s=>({id:s.id,clockInUtc:s.clock_in_utc,
        clockOutUtc:s.clock_out_utc,state:s.state})),
      nowUtc:now
    });
   }catch{return json({error:"LEAVE_RECONCILIATION_UNAVAILABLE"},503);}
  }
  let worked = 0;
  let recentActivity: { type: string; at: string }[] | null = null;
  if (open) {
    const { data: rows, error: activityError } = await a.admin.from("tt_time_punches_raw").select("*").eq("organization_id", a.org).eq("employee_id", employeeId).eq("work_session_id", open.id).eq("verdict", "ACCEPTED");
    // Expose only the accepted activity type/time from this already-authorized session.
    // Never include GPS, device evidence or attestation content.
    if (!activityError) recentActivity = (rows ?? [])
      .map(r => rowToPunch(r as never))
      .filter(r => ["CLOCK_IN","BREAK_START","BREAK_END","CLOCK_OUT"].includes(r.type))
      .sort((a,b) => Date.parse(a.recordedAtUtc)-Date.parse(b.recordedAtUtc))
      .slice(-12).map(r=>({type:r.type,at:r.recordedAtUtc}));
    // Cálculo provisional al instante (no se persiste) para el cronómetro de minutos pagables.
    worked = calculateDailyTimecard({ employeeId, sessionId: open.id, timezone: ctx.timezone, punches: (rows ?? []).map(r => rowToPunch(r as never)), shift, policy: ctx.policy, approvedLeaveIntervals, holidays: [], weekToDate: week, overtimePreApprovedMinutes: Number.MAX_SAFE_INTEGER, overtimeDestination: "PAY", compBankBalanceMinutes: 0, previousClockOutUtc: null, hourlyRateCents: null, nowUtc: now }).workedMinutes;
  }
  const status = computeShiftStatus({
    nowUtc: now, state: (open?.state ?? "OUT_OF_SHIFT") as SessionState, policy: ctx.policy, shift:attendanceShift, clockInUtc: open?.clock_in_utc ?? null,
    currentSegmentStartUtc: open?.current_segment_start_utc ?? null, mealTakenCodes: open?.meal_codes_taken ?? [], workedMinutesSoFar: worked, weekToDate: week, currentBreakCode: open?.current_break_code ?? null,
  });
  const p = ctx.policy;
  return json({
    employeeId, sessionId: open?.id ?? null, ...status, timezone: ctx.timezone, todayLocal: today, shift,
    approvedLeaveIntervals,approvedFullDayLeave,attendanceShift,leaveReconciliation,
    recentActivity,
    week: { workedMinutes: week.workedMinutes, overtimeMinutes: week.overtimeMinutes, doubleOvertimeMinutesUsed: week.doubleMinutesUsed, targetMinutes: p.workSchedule.targetWeeklyMinutes },
    rules: {
      earlyClockInLimitMins: p.punchWindow.earlyClockInLimitMins, earlyClockInAction: p.punchWindow.earlyClockInAction, gracePeriodMins: p.gracePeriod.gracePeriodMins,
      breaks: p.breakMeal.types.map(b => ({ code: b.code, kind: b.kind, minMinutes: b.minMinutes, maxMinutes: b.maxMinutes, window: [b.windowStartAfterMins, b.windowEndAfterMins], required: b.required, lockoutEarlyReturn: b.lockoutEarlyReturn })),
      overtime: { regime: p.overtime.regime, requirePreApproval: p.overtime.requirePreApproval }, restPeriodHours: p.restPeriod.minHoursBetweenShifts,
      verification: { gps: p.verification.gps, biometric: p.verification.biometric, blockMockLocations: p.verification.blockMockLocations },
      autoClockOutAfterHours: p.exceptions.autoClockOutAfterHours,
    },
  });
}
