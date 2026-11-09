import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {cycleForDate,cyclesThrough,proratedFixedUnits,scheduledAccrualDates} from "../lib/leave/cycles.ts";

test("ciclo semestral por año calendario no crea saldos antes del ingreso",()=>{
 const cfg={basis:"CALENDAR",startMonth:1,durationMonths:6} as const;
 const first=cycleForDate("2026-07-04","2026-07-01",cfg);
 assert.equal(first?.start,"2026-07-01");
 assert.equal(first?.end,"2026-12-31");
 assert.equal(cyclesThrough("2026-07-04","2026-07-01",cfg).length,1);
 assert.equal(cycleForDate("2026-06-30","2026-07-01",cfg),null);
});
test("devengos del día 31 conservan ancla de contratación",()=>{
 const months=scheduledAccrualDates("2026-01-01","2026-04-30","2026-01-31","MENSIVERSARY");
 assert.deepEqual(months,["2026-01-31","2026-02-28","2026-03-31","2026-04-30"]);
});
test("el prorrateo del primer año no concede derechos automáticamente",()=>{
 const cycle=cycleForDate("2026-12-31","2026-07-01",{basis:"CALENDAR",startMonth:1,durationMonths:12});
 assert.equal(proratedFixedUnits(24,cycle!,"MONTHS"),12);
 const server=readFileSync("lib/leave/cycles-server.ts","utf8");
 assert.match(server,/projection=\{units:proratedFixedUnits/);
 assert.match(server,/employee_accrual_buckets/);
 assert.match(server,/leave_ledger_entries/);
 assert.doesNotMatch(server,/\.insert\(/);
});
test("API de ciclos limita consulta por pertenencia y bloquea otros empleados",()=>{
 const route=readFileSync("app/api/v1/leave/cycles/route.ts","utf8");
 assert.match(route,/ttActor\(/);
 assert.match(route,/!a\.isAdmin&&employeeId!==a\.employeeId/);
 assert.match(route,/loadLeaveCycleSummary/);
});
test("navegación de ciclos no ofrece meses antes del ingreso",()=>{
 const page=readFileSync("app/time-off/ciclos/page.tsx","utf8");
 assert.match(page,/const canPrev=firstMonth!==null&&previous>=firstMonth/);
 assert.match(page,/Ver mis ciclos e historial|Historial de ciclos de vacaciones/);
 const timeoff=readFileSync("app/asistencia/ausencias/page.tsx","utf8");
 assert.match(timeoff,/time-off\/ciclos/);
 const attendance=readFileSync("app/asistencia/page.tsx","utf8");
 assert.match(attendance,/asistencia\/historial/);
});
