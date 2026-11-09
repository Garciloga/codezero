import test from "node:test";
import assert from "node:assert/strict";
import {dateCovered,rangeCovered,firstEmploymentDate} from "../lib/hr/employment-dates.ts";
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
