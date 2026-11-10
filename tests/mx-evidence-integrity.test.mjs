import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { inspectMxAttendanceEvidence, inspectMxScheduledShiftCoverage } from "../lib/time-tracking/mx-evidence-integrity.ts";

const session = (id, overrides={}) => ({
  id, employee_id:"employee-a", work_date_local:"2026-11-07",
  clock_in_utc:"2026-11-07T14:00:00Z", clock_out_utc:"2026-11-07T22:00:00Z",
  state:"COMPLETED", requires_review:false, hr_review_blocked:false,
  ...overrides,
});
const punch = (id, punch_type, verdict="ACCEPTED") => ({
  work_session_id:id, punch_type, verdict,
});

test("horario cerrado sólo se considera evidenciado con marcas aceptadas de entrada y salida", () => {
  const result = inspectMxAttendanceEvidence([session("a")], [
    punch("a","CLOCK_IN"), punch("a","CLOCK_OUT")
  ]);
  assert.equal(result.sessionCount,1);
  assert.equal(result.flaggedSessionCount,0);
  assert.deepEqual(result.findings,[]);
});

test("un autocierre no se presenta como salida fichada; marcas rechazadas no sirven de evidencia", () => {
  const input=[session("a", {
    state:"AUTO_CLOSED_ANOMALY",requires_review:true
  })];
  const result=inspectMxAttendanceEvidence(input, [
    punch("a","CLOCK_IN"),punch("a","CLOCK_OUT","REJECTED")
  ]);
  assert.deepEqual(result.findings[0].issues,[
    "NO_ACCEPTED_CLOCK_OUT","AUTO_CLOSED_ANOMALY","PENDING_HUMAN_REVIEW"
  ]);
  assert.equal(result.issueCounts.NO_ACCEPTED_CLOCK_OUT,1);
  assert.equal(result.issueCounts.AUTO_CLOSED_ANOMALY,1);
  assert.equal(result.flaggedSessionCount,1);
});

test("marca de otra sesión, aun del mismo empleado, no completa el expediente", () => {
  const r=inspectMxAttendanceEvidence([session("a"),session("b", { employee_id:"employee-b" })],[
    punch("a","CLOCK_IN"),punch("a","CLOCK_OUT"),punch("b","CLOCK_IN")
  ]);
  assert.equal(r.flaggedSessionCount,1);
  assert.equal(r.findings[0].sessionId,"b");
  assert.deepEqual(r.findings[0].issues,["NO_ACCEPTED_CLOCK_OUT"]);
});

test("revisa inicio, fin y orden temporal sin modificar la evidencia de entrada", () => {
  const s=session("a",{clock_in_utc:null,clock_out_utc:"2026-11-07T22:00:00Z",hr_review_blocked:true});
  const original=structuredClone(s);
  const result=inspectMxAttendanceEvidence([s,session("b",{
    clock_in_utc:"2026-11-07T22:00:00Z",clock_out_utc:"2026-11-07T22:00:00Z"
  })],[punch("a","CLOCK_OUT"),punch("b","CLOCK_IN"),punch("b","CLOCK_OUT")]);
  assert.deepEqual(s,original);
  assert.deepEqual(result.findings[0].issues,["NO_ACCEPTED_CLOCK_IN","PENDING_HUMAN_REVIEW"]);
  assert.deepEqual(result.findings[1].issues,["INVALID_SESSION_TIMES"]);
});

test("contrato: el expediente incorpora sesiones, indicadores de integridad y advertencia no certificada", () => {
  const route=readFileSync(new URL("../app/api/v1/attendance-compliance/route.ts",import.meta.url),"utf8");
  assert.match(route,/inspectMxAttendanceEvidence\(/);
  assert.match(route,/tt_work_sessions/);
  assert.match(route,/ALERTA_INTEGRIDAD/);
  assert.match(route,/NO_ACCEPTED_CLOCK_OUT/);
  assert.match(route,/flaggedSessionCount/);
  assert.match(route,/Expediente tecnico preparatorio/);
});

test("un turno vencido y sin sesión se señala preventivamente, no se declara infracción", () => {
  const shift={id:"shift-a",employeeId:"employee-a",workDateLocal:"2026-11-06",
    startUtc:"2026-11-06T14:00:00Z",endUtc:"2026-11-06T22:00:00Z",status:"SCHEDULED"};
  const result=inspectMxScheduledShiftCoverage([shift],[],"2026-11-07T01:00:00Z");
  assert.deepEqual(result,[{shiftId:"shift-a",employeeId:"employee-a",
    workDateLocal:"2026-11-06",issue:"SCHEDULED_SHIFT_WITHOUT_SESSION"}]);
  assert.deepEqual(inspectMxScheduledShiftCoverage([shift],[],"2026-11-06T15:00:00Z"),[]);
  assert.deepEqual(inspectMxScheduledShiftCoverage([{...shift,status:"CANCELLED"}],[],"2026-11-07T01:00:00Z"),[]);
});

test("un turno sí se cubre por vínculo de sesión o fichaje en su intervalo", () => {
  const shift={id:"shift-a",employeeId:"employee-a",workDateLocal:"2026-11-06",
    startUtc:"2026-11-06T14:00:00Z",endUtc:"2026-11-06T22:00:00Z",status:"SCHEDULED"};
  const linked=session("session-a",{work_date_local:"2026-11-06",scheduled_shift_id:"shift-a"});
  assert.deepEqual(inspectMxScheduledShiftCoverage([shift],[linked],"2026-11-07T01:00:00Z"),[]);
  const fallback=session("session-b",{work_date_local:"2026-11-06",
    clock_in_utc:"2026-11-06T14:05:00Z"});
  assert.deepEqual(inspectMxScheduledShiftCoverage([shift],[fallback],"2026-11-07T01:00:00Z"),[]);
  assert.equal(inspectMxScheduledShiftCoverage([shift],[session("other",{
    employee_id:"employee-other",work_date_local:"2026-11-06"})],"2026-11-07T01:00:00Z").length,1);
});
