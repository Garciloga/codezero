import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mexicanLaborLimits, effectiveMexicanPolicy, safeCsv } from "../lib/time-tracking/mx-compliance.ts";
import { MX_LFT_POLICY, US_FLSA_POLICY } from "../lib/time-tracking/policy.ts";

test("DOF 01/05/2026: topes semanales ordinarios y extraordinarios cambian por año", () => {
  const ordinary = [48,46,44,42,40], extra = [9,9,10,11,12];
  for (const [i,year] of [2026,2027,2028,2029,2030].entries()) {
    const l = mexicanLaborLimits(year+"-07-01");
    assert.equal(l.ordinaryWeeklyMinutes, ordinary[i]*60);
    assert.equal(l.doubleOvertimeWeeklyMinutes, extra[i]*60);
    assert.equal(l.overtimeDailyMinutes, 240);
    assert.equal(l.overtimeDaysPerWeek, 4);
  }
  assert.equal(mexicanLaborLimits("2026-04-30").overtimeDailyMinutes,180);
  assert.equal(mexicanLaborLimits("2036-05-01").ordinaryWeeklyMinutes,2400);
  assert.equal(mexicanLaborLimits("2036-05-01").doubleOvertimeWeeklyMinutes,720);
  assert.throws(()=> mexicanLaborLimits("2026-02-31"), /INVALID_LOCAL_DATE/);
});

test("El motor aplica política MX efectiva por fecha, sin alterar historial ni otros países", () => {
  const original = structuredClone(MX_LFT_POLICY);
  const prior = effectiveMexicanPolicy(original,"2026-04-30");
  assert.equal(prior.overtime.mxDoubleDailyCapMinutes,180);
  for (const [year,ordinary,extra] of [[2026,48,9],[2027,46,9],[2028,44,10],[2029,42,11],[2030,40,12]]) {
    const effective = effectiveMexicanPolicy(original,year+"-09-07");
    assert.equal(effective.overtime.weeklyThresholdMinutes,ordinary*60);
    assert.equal(effective.overtime.mxDoubleWeeklyCapMinutes,extra*60);
    assert.equal(effective.overtime.mxDoubleDailyCapMinutes,240);
    assert.equal(effective.overtime.mxDoubleMaxDaysPerWeek,4);
  }
  assert.deepEqual(original,MX_LFT_POLICY,"el original es inmutable");
  assert.equal(effectiveMexicanPolicy(US_FLSA_POLICY,"2030-09-07"),US_FLSA_POLICY);
  const strict = structuredClone(original);
  strict.overtime.mxDoubleWeeklyCapMinutes = 480;
  strict.workSchedule.targetWeeklyMinutes = 2100;
  const effective = effectiveMexicanPolicy(strict,"2030-07-01");
  assert.equal(effective.overtime.mxDoubleWeeklyCapMinutes,480,"conserva máximos más protectores");
  assert.equal(effective.workSchedule.targetWeeklyMinutes,2100);
});

test("CSV de inspección neutraliza fórmulas, comillas y filas maliciosas", () => {
  const csv = safeCsv([["col","dato"],["formula","=SUM(1,1)"],["+prefix","hola,\n\"mundo\""],["@link","-5"]]);
  assert.ok(csv.includes("'=SUM(1,1)"));
  assert.ok(csv.includes("'+prefix"));
  assert.ok(csv.includes("'@link"));
  assert.ok(csv.includes("'-5"));
  assert.ok(csv.includes('"hola,\n""mundo"""'));
});

test("Rutas de cumplimiento exigen autorización por organización y avisos con aceptación individual", () => {
  const route = readFileSync(new URL("../app/api/v1/attendance-compliance/route.ts",import.meta.url),"utf8");
  const db = readFileSync(new URL("../supabase/migrations/20261110100000_mx_attendance_compliance.sql",import.meta.url),"utf8");
  assert.match(route,/ttActor\(req, body\.organizationId/);
  assert.match(route,/need: action === "accept" \? "member" : "admin"/);
  assert.match(route,/employee\?\.user_id !== userId/);
  assert.match(route,/latest\.id !== body\.noticeId/);
  assert.match(route,/\.eq\("organization_id", org\)/);
  assert.match(route,/CSV_INTEGRITY_FAILED/);
  assert.match(route,/PDF_INTEGRITY_FAILED/);
  assert.match(db,/tt_mx_attendance_acknowledgements/);
  assert.match(db,/tt_mx_exports_immutable/);
  assert.match(db,/tt_mx_ack_immutable/);
  assert.match(db,/enable row level security/i);
  assert.match(db,/revoke all on/i);
  assert.doesNotMatch(db,/grant insert.*authenticated/i);
});

// ---- Reforma 40 h: cambio de año y semanas que cruzan el 1 de enero ----
import { mexicanWeekLimits, MX_LABOR_LIMIT_SCHEDULE, MX_LIMITS_VALIDATION } from "../lib/time-tracking/mx-compliance.ts";
import { calculateDailyTimecard } from "../lib/time-tracking/engine.ts";

test("calendario: el tope cambia exactamente el 1 de enero y todo umbral está por validar", () => {
  for (const [y, h] of [[2026,48],[2027,46],[2028,44],[2029,42]]) {
    assert.equal(mexicanLaborLimits(`${y}-12-31`).ordinaryWeeklyMinutes, h*60);
    assert.equal(mexicanLaborLimits(`${y+1}-01-01`).ordinaryWeeklyMinutes, (h-2)*60);
  }
  assert.equal(mexicanLaborLimits("2029-12-31").doubleOvertimeWeeklyMinutes, 660);
  assert.equal(mexicanLaborLimits("2030-01-01").doubleOvertimeWeeklyMinutes, 720);
  assert.equal(mexicanLaborLimits("2031-01-01").ordinaryWeeklyMinutes, 2400);
  assert.equal(mexicanLaborLimits("2025-12-31").ordinaryWeeklyMinutes, 2880);
  assert.ok(MX_LABOR_LIMIT_SCHEDULE.every(r => r.validation === MX_LIMITS_VALIDATION));
});

test("semana que cruza el 1 de enero usa el límite más protector en alertas", () => {
  const w = mexicanWeekLimits("2026-12-28"); // lun 28 dic 2026 → dom 3 ene 2027
  assert.equal(w.ordinaryWeeklyMinutes, 46*60);
  assert.equal(w.doubleOvertimeWeeklyMinutes, 9*60);
  assert.equal(mexicanWeekLimits("2028-12-28").doubleOvertimeWeeklyMinutes, 10*60, "2028→2029 sube; gana el menor");
  assert.equal(mexicanWeekLimits("2027-01-04").ordinaryWeeklyMinutes, 46*60);
});

test("motor: umbral semanal depende de la fecha de la jornada (31 dic vs 1 ene)", () => {
  const TZ = "America/Mexico_City";
  const day = (date, wtdWorked) => {
    const at = (h) => new Date(`${date}T${h}-06:00`).toISOString();
    const punch = (id, type, h) => ({ id, clientPunchId: "c-" + id + "-000000", type, recordedAtUtc: at(h), receivedAtUtc: at(h), timezoneOffsetMinutes: -360, ianaTimezone: TZ, isOfflineSync: false });
    return calculateDailyTimecard({ employeeId: "e", sessionId: "s", timezone: TZ,
      punches: [punch("a","CLOCK_IN","08:00:00"), punch("b","CLOCK_OUT","16:00:00")],
      shift: { id: "sh", startUtc: at("08:00:00"), endUtc: at("16:00:00"), expectedBreakMinutes: 0 },
      policy: { ...MX_LFT_POLICY, breakMeal: { types: [] } }, holidays: [],
      weekToDate: { workedMinutes: wtdWorked, overtimeMinutes: 0, doubleMinutesUsed: 0, daysWithOvertime: 0 },
      overtimePreApprovedMinutes: 600, overtimeDestination: "PAY", compBankBalanceMinutes: 0, previousClockOutUtc: null, hourlyRateCents: 6000, nowUtc: new Date(`${date}T23:00:00-06:00`).toISOString() });
  };
  // Mismo acumulado semanal (2400 min) + 480 min = 2880: 48 h exactas.
  assert.equal(day("2026-12-31", 2400).overtimeMinutes, 0, "2026: 48 h, sin extra");
  assert.equal(day("2027-01-01", 2400).overtimeMinutes, 120, "2027: 46 h, 2 h extra");
  assert.equal(day("2030-01-01", 2400).overtimeMinutes, 480, "2030: 40 h");
});

test("migración 20261113: paridad con el calendario en código, sin tocar periodos cerrados", () => {
  const sql = readFileSync(new URL("../supabase/migrations/20261113090000_mx_labor_limit_schedule.sql",import.meta.url),"utf8");
  for (const r of MX_LABOR_LIMIT_SCHEDULE)
    assert.ok(sql.includes(`(${r.year},${r.ordinaryWeeklyHours*60},${r.doubleOvertimeWeeklyHours*60})`), "año "+r.year);
  assert.match(sql,/por validar con abogado laboral/);
  assert.doesNotMatch(sql,/\b(update|delete from|insert into)\s+public\.tt_(calculated_timecards|payroll_periods)/i);
});

test("turno nocturno 31 dic → 1 ene se calcula con la fecha de inicio de la jornada", () => {
  const TZ = "America/Mexico_City", at = (d,h) => new Date(`${d}T${h}-06:00`).toISOString();
  const p = (id,type,d,h) => ({ id, clientPunchId: "c-"+id+"-000000", type, recordedAtUtc: at(d,h), receivedAtUtc: at(d,h), timezoneOffsetMinutes: -360, ianaTimezone: TZ, isOfflineSync: false });
  const r = calculateDailyTimecard({ employeeId:"e", sessionId:"s", timezone:TZ,
    punches:[p("a","CLOCK_IN","2026-12-31","22:00:00"), p("b","CLOCK_OUT","2027-01-01","06:00:00")],
    shift:{ id:"sh", startUtc:at("2026-12-31","22:00:00"), endUtc:at("2027-01-01","06:00:00"), expectedBreakMinutes:0 },
    policy:{ ...MX_LFT_POLICY, breakMeal:{ types:[] } }, holidays:[],
    weekToDate:{ workedMinutes:2400, overtimeMinutes:0, doubleMinutesUsed:0, daysWithOvertime:0 },
    overtimePreApprovedMinutes:600, overtimeDestination:"PAY", compBankBalanceMinutes:0, previousClockOutUtc:null, hourlyRateCents:6000, nowUtc:at("2027-01-02","12:00:00") });
  assert.equal(r.workDateLocal, "2026-12-31");
  // Sin extra semanal (2400+480 = 2880 = 48 h de 2026); los 60 min vienen del máximo diario nocturno (7 h), no del tope semanal.
  assert.equal(r.overtimeMinutes, 60);
  assert.equal(r.dayType, "NIGHT");
});

import { rankCoverageCandidates } from "../lib/time-tracking/proactive.ts";

test("cobertura: el tope de extras sube en la frontera 2028→2029 según la fecha del turno", () => {
  const open = { id: "o", startUtc: "2029-01-01T14:00:00Z", endUtc: "2029-01-01T22:00:00Z", expectedBreakMinutes: 0, branchId: null, role: null };
  const cand = { employeeId: "c", available: true, weekWorkedMinutes: 2000, weekOvertimeMinutes: 630, weekDoubleMinutesUsed: 0, scheduledIntervals: [], lastClockOutUtc: null, qualifiedRoles: [], branchIds: [] };
  const rank = date => rankCoverageCandidates(open, [cand], effectiveMexicanPolicy(MX_LFT_POLICY, date));
  assert.deepEqual(rank("2028-12-31").rejected[0].reasonsRejected, ["WEEKLY_OVERTIME_LIMIT"], "2028: tope 10 h (600) < 630");
  assert.equal(rank("2029-01-01").eligible.length, 1, "2029: tope 11 h (660) ≥ 630");
});

test("cron de cobertura y página de cumplimiento usan la fecha del turno y el estado de validación", () => {
  const cron = readFileSync(new URL("../app/api/cron/time-tracking-coverage/route.ts",import.meta.url),"utf8");
  assert.match(cron,/shiftDay = localParts\(Date\.parse\(s\.start_utc\)/);
  assert.match(cron,/loadEmployeeContext\(admin, org, s\.employee_id, shiftDay\)/);
  const page = readFileSync(new URL("../app/asistencia/cumplimiento/page.tsx",import.meta.url),"utf8");
  assert.match(page,/MX_LABOR_LIMIT_SCHEDULE\.map/);
  assert.match(page,/<th>Validación<\/th>/);
});

test("compatibilidad con despliegue previo a la migración: lectura y guardado toleran la columna ausente", () => {
  const m = readFileSync(new URL("../lib/time-tracking/overtime-metrics.ts",import.meta.url),"utf8");
  const r = readFileSync(new URL("../app/api/v1/overtime/settings/route.ts",import.meta.url),"utf8");
  assert.match(m,/isMissingColumn/); assert.match(m,/42703/); assert.match(m,/PGRST204/);
  assert.match(r,/isMissingColumn\(error\)\)\(\{data,error\}/);
  assert.match(r,/upsert\(row,\{onConflict/);
});

import { upcomingMxLimitChange } from "../lib/time-tracking/mx-compliance.ts";

test("aviso del 1 de enero: aparece 60 días antes y 45 después, solo cuando el tope baja", () => {
  const n = upcomingMxLimitChange("2026-11-14");
  assert.equal(n.effectiveFrom, "2027-01-01"); assert.equal(n.fromOrdinaryHours, 48); assert.equal(n.toOrdinaryHours, 46); assert.equal(n.daysUntil, 48);
  assert.match(n.message, /no ajusta tarifas ni sueldos automáticamente/); assert.match(n.message, /por validar con abogado laboral/);
  assert.equal(upcomingMxLimitChange("2026-11-01"), null, "62 días antes: aún no");
  assert.equal(upcomingMxLimitChange("2026-11-02").daysUntil, 60, "límite inclusivo");
  assert.equal(upcomingMxLimitChange("2027-01-01").daysUntil, 0);
  assert.ok(upcomingMxLimitChange("2027-02-15"), "45 días después: aún");
  assert.equal(upcomingMxLimitChange("2027-02-16"), null);
  assert.equal(upcomingMxLimitChange("2029-12-20").toOrdinaryHours, 40);
  assert.equal(upcomingMxLimitChange("2030-12-20"), null, "2031 no baja más");
  assert.equal(upcomingMxLimitChange("2026-07-01"), null);
  assert.throws(() => upcomingMxLimitChange("2026-13-01"), /INVALID_LOCAL_DATE/);
  const page = readFileSync(new URL("../app/asistencia/cumplimiento/page.tsx",import.meta.url),"utf8");
  const cfg = readFileSync(new URL("../app/asistencia/configuracion/page.tsx",import.meta.url),"utf8");
  assert.match(page, /isAdmin \? upcomingMxLimitChange/); assert.match(cfg, /limitNotice/);
});
