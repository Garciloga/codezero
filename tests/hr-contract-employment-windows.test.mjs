import test from "node:test";
import assert from "node:assert/strict";
import {dateCovered,rangeCovered,firstEmploymentDate,lastCoveredDayInMonth,continuousEmploymentStart} from "../lib/hr/employment-dates.ts";
import {readFileSync} from "node:fs";

const feb={start:"2026-02-01",end:"2026-02-28"};
const mar={start:"2026-03-01",end:"2026-03-31"};
test("no hay periodo ni horas previas al ingreso",()=>{
 assert.equal(dateCovered("2026-01-31",[feb]),false);
 assert.equal(dateCovered("2026-02-01",[feb]),true);
 assert.equal(firstEmploymentDate([mar,feb]),"2026-02-01");
 assert.equal(rangeCovered("2026-01-01","2026-02-15",[feb]),false);
});
test("periodos entre contratos continuos pueden consultarse y deducirse",()=>{
 assert.equal(rangeCovered("2026-02-15","2026-03-15",[mar,feb]),true);
});
test("un periodo con un solo día sin contrato está fuera de cobertura",()=>{
 const april={start:"2026-04-01",end:null};
 assert.equal(rangeCovered("2026-03-28","2026-04-05",[feb,april]),false);
 assert.equal(rangeCovered("2026-04-01","2027-01-01",[april]),true);
});
test("corte canónico aplicado a Time Tracking, Time Off y políticas",()=>{
 const tt=readFileSync("lib/time-tracking/server.ts","utf8");
 const leave=readFileSync("lib/leave/server.ts","utf8");
 assert.match(tt,/readEmploymentGuard/);
 assert.match(tt,/employment\.covers\(onDate\)/);
 assert.match(leave,/employment\.coversPeriod\(startDate,endDate\)/);
 assert.match(leave,/LEAVE_OUTSIDE_EMPLOYMENT_CONTRACT/);
});

test("el mes de terminación conserva su último día contratado en vacaciones",()=>{
 const windows=[{start:"2026-02-01",end:"2026-06-15"}];
 assert.equal(lastCoveredDayInMonth("2026-06","2026-08-01",windows),"2026-06-15");
 assert.equal(lastCoveredDayInMonth("2026-07","2026-08-01",windows),null);
});
test("el mes de recontratación usa la última vigencia y no genera días en el hueco",()=>{
 const windows=[{start:"2026-01-01",end:"2026-03-20"},
                {start:"2026-03-25",end:"2026-03-27"}];
 assert.equal(lastCoveredDayInMonth("2026-03","2026-03-26",windows),"2026-03-26");
 assert.equal(lastCoveredDayInMonth("2026-03","2026-03-31",windows),"2026-03-27");
 assert.equal(lastCoveredDayInMonth("2026-04","2026-04-12",windows),null);
});
test("el empleado que aún no ingresa no puede ver ciclos futuros",()=>{
 assert.equal(lastCoveredDayInMonth("2026-11","2026-11-08",
   [{start:"2026-11-09",end:null}]),null);
});
test("el resumen usa el corte efectivo para meses de baja o discontinuidad",()=>{
 const s=readFileSync("lib/leave/cycles-server.ts","utf8");
 assert.match(s,/lastCoveredDayInMonth\(args\.month,today,guard\.windows\)/);
 assert.match(s,/if\(!asOf\)return .*OUTSIDE_CONTRACT/);
});

test("renovación consecutiva preserva antigüedad, interrupción la reinicia",()=>{
 const contracts=[
  {start:"2025-01-01",end:"2025-03-31"},
  {start:"2025-04-01",end:"2025-09-30"},
  {start:"2026-02-10",end:null}
 ];
 assert.equal(continuousEmploymentStart("2025-07-01",contracts),"2025-01-01");
 assert.equal(continuousEmploymentStart("2025-12-01",contracts),null);
 assert.equal(continuousEmploymentStart("2026-03-01",contracts),"2026-02-10");
});
test("Time Off proyecta solo dentro del nuevo tramo y no asume 'hired_on' como guard",()=>{
 const leave=readFileSync("lib/leave/server.ts","utf8");
 assert.match(leave,/continuousEmploymentStart\(startDate,employment\.windows\)/);
 assert.match(leave,/hiredOn:tenureStart/);
 assert.match(leave,/from:onDate<tenureStart\?tenureStart:onDate/);
 assert.doesNotMatch(leave,/employment\.hired_on/);
});
