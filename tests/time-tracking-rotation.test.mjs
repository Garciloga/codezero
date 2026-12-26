import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { COVERAGE_TEMPLATE, generateRotation, patternFor, periodIndex, shiftsPerMember, staggeredOffsets, validatePlan } from "../lib/time-tracking/rotation.ts";

const members = [{ employeeId: "isaac", name: "Isaac", offset: 0 }, { employeeId: "ignacio", name: "Ignacio", offset: 1 }, { employeeId: "diego", name: "Diego", offset: 2 }];
const plan = { anchorDate: "2026-12-07", rotateEvery: "MONTH", patterns: COVERAGE_TEMPLATE, members, minCoverage: 1 };

test("cada mes todos avanzan un patrón y nunca coinciden dos en el mismo", () => {
  assert.equal(periodIndex(plan, "2026-12-31"), 0);
  assert.equal(periodIndex(plan, "2027-01-01"), 1);
  for (const date of ["2026-12-10", "2027-01-10", "2027-02-10", "2027-03-10"]) {
    const codes = members.map(m => patternFor(plan, m, date).code);
    assert.equal(new Set(codes).size, 3, date);
  }
  assert.equal(patternFor(plan, members[0], "2026-12-10").code, "A");
  assert.equal(patternFor(plan, members[0], "2027-01-10").code, "B");
  assert.equal(patternFor(plan, members[0], "2027-03-10").code, "A");
});

test("rotación semanal usa la fecha de arranque como inicio de periodo", () => {
  const w = { ...plan, rotateEvery: "WEEK" };
  assert.equal(periodIndex(w, "2026-12-13"), 0);
  assert.equal(periodIndex(w, "2026-12-14"), 1);
});

test("los tres patrones cubren los 7 días y los festivos obligatorios quedan cerrados", () => {
  const closed = new Map([["2026-12-25", "Navidad"]]);
  const { days, shifts } = generateRotation(plan, "2026-12-01", "2026-12-31", closed);
  assert.equal(days[0].date, "2026-12-07", "no genera antes del arranque");
  const xmas = days.find(d => d.date === "2026-12-25");
  assert.equal(xmas.closed, true);
  assert.equal(shifts.some(s => s.date === "2026-12-25"), false);
  assert.equal(days.filter(d => !d.closed).every(d => d.onDuty.length >= 1), true);
  assert.deepEqual(days.filter(d => d.belowMinimum), []);
});

test("detecta días por debajo del mínimo y turnos que cruzan la medianoche", () => {
  const night = { ...plan, minCoverage: 3, patterns: [{ code: "N", label: "Noche", weekdays: [1, 2, 3, 4, 5], start: "22:00", end: "06:00", breakMinutes: 30 }], members: [members[0]] };
  const { days, shifts } = generateRotation(night, "2026-12-07", "2026-12-13");
  assert.equal(days.every(d => d.belowMinimum), true);
  assert.equal(shifts[0].endDate, "2026-12-08");
});

test("validación y reparto parejo", () => {
  assert.deepEqual(validatePlan(plan), []);
  assert.ok(validatePlan({ ...plan, members: [] }).length);
  assert.ok(validatePlan({ ...plan, patterns: [{ ...COVERAGE_TEMPLATE[0], weekdays: [] }] }).length);
  assert.ok(validatePlan({ ...plan, members: [members[0], members[0]] }).length);
  assert.deepEqual(staggeredOffsets(5, 3), [0, 1, 2, 0, 1]);
  const { shifts } = generateRotation(plan, "2027-01-01", "2027-12-31");
  const n = shiftsPerMember(plan, shifts).map(x => x.shifts);
  assert.ok(Math.max(...n) - Math.min(...n) <= 12, `reparto anual (meses de distinto largo): ${n}`);
});

test("migración: RLS de supervisor y columna aditiva en turnos programados", () => {
  const sql = readFileSync(new URL("../supabase/migrations/20261124090000_tt_rotation_plans.sql", import.meta.url), "utf8");
  assert.match(sql, /enable row level security/);
  assert.match(sql, /tt_is_manager\(organization_id\)/);
  assert.match(sql, /add column rotation_plan_id uuid;/);
  assert.doesNotMatch(sql, /drop (table|column)/i);
});

test("las solicitudes conservan sus tipos y totales por fecha y persona", async () => {
  const { isRotationRequestDate, isRotationRequestType, ROTATION_REQUEST_TYPES, summarizeRotationRequests } =
    await import("../lib/time-tracking/rotation-requests.ts");
  assert.equal(ROTATION_REQUEST_TYPES.EMERGENCY, "Emergencia");
  assert.equal(ROTATION_REQUEST_TYPES.SICK_LEAVE, "Incapacidad/enfermedad");
  assert.equal(isRotationRequestType("toString"), false);
  assert.equal(isRotationRequestType("EMERGENCY"), true);
  assert.equal(isRotationRequestDate("2026-02-30"), false);
  assert.equal(isRotationRequestDate("2028-02-29"), true);
  const requests = [
    { id: "1", employee_id: "a", request_date: "2026-12-08", request_type: "EMERGENCY" },
    { id: "2", employee_id: "b", request_date: "2026-12-08", request_type: "SICK_LEAVE" },
    { id: "3", employee_id: "a", request_date: "2026-12-09", request_type: "PERMISSION" },
  ];
  const summary = summarizeRotationRequests(requests);
  assert.deepEqual(summary.byDate.get("2026-12-08"), requests.slice(0, 2));
  assert.deepEqual([...summary.byEmployee], [["a", 2], ["b", 1]]);
  assert.deepEqual(summary.byType, { PERMISSION: 1, VACATION: 0, EMERGENCY: 1, SICK_LEAVE: 1 });
});

test("avisos de cobertura: solo días en que faltaría gente, con quién está libre", async () => {
  const { rotationCoverageAlerts, summarizeRotationRequests } = await import("../lib/time-tracking/rotation-requests.ts");
  const request = (employee_id, request_date, request_type) => ({ id: `${employee_id}${request_date}`, employee_id, request_date, request_type });
  const days = [
    { date: "2027-01-04", closed: false, onDuty: ["a", "b"] },
    { date: "2027-01-05", closed: false, onDuty: ["a", "b", "c"] },
    { date: "2027-01-06", closed: true, onDuty: [] },
    { date: "2027-01-07", closed: false, onDuty: ["b", "c"] },
    { date: "2027-01-08", closed: false, onDuty: ["a", "b"] },
  ];
  const { byDate } = summarizeRotationRequests([
    request("a", "2027-01-04", "SICK_LEAVE"), // quedan 1 de 2: aviso urgente
    request("a", "2027-01-05", "EMERGENCY"),  // quedan 2: cumple el mínimo
    request("b", "2027-01-06", "PERMISSION"), // día cerrado
    request("a", "2027-01-07", "EMERGENCY"),  // no tenía turno
    request("b", "2027-01-08", "VACATION"), request("c", "2027-01-08", "PERMISSION"), // c estaba libre, pero pidió permiso
  ]);
  assert.deepEqual(rotationCoverageAlerts(days, byDate, ["a", "b", "c", "d"], 2), [
    { date: "2027-01-04", scheduled: 2, remaining: 1, absent: ["a"], available: ["c", "d"], urgent: true },
    { date: "2027-01-08", scheduled: 2, remaining: 1, absent: ["b"], available: ["d"], urgent: false },
  ]);
  assert.deepEqual(rotationCoverageAlerts(days, byDate, ["a", "b", "c", "d"], 0), []);
});
