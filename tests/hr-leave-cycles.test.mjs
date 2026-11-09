import test from "node:test";
import assert from "node:assert/strict";
import {cycleForDate,cyclesThrough,proratedFixedUnits,scheduledAccrualDates} from "../lib/leave/cycles.ts";
test("año calendario con ingreso el 1 julio da 12 de 24 días",()=>{
 const c=cycleForDate("2026-08-01","2026-07-01",{basis:"CALENDAR",startMonth:1,durationMonths:12});
 assert.deepEqual(c,{start:"2026-01-01",end:"2026-12-31",visibleFrom:"2026-07-01",visibleTo:"2026-12-31"});
 assert.equal(proratedFixedUnits(24,c!,"MONTHS"),12);
});
test("contrato del 31: mensiversarios febrero 28 y marzo 31",()=>{
 const s={basis:"CONTRACT",startMonth:1,durationMonths:1} as const;
 assert.equal(cycleForDate("2026-02-28","2026-01-31",s)?.start,"2026-02-28");
 assert.equal(cycleForDate("2026-03-31","2026-01-31",s)?.start,"2026-03-31");
 assert.deepEqual(scheduledAccrualDates("2026-02-01","2026-03-31","2026-01-31","MENSIVERSARY"),
   ["2026-02-28","2026-03-31"]);
});
test("no hay ciclos ni devengos antes del primer contrato",()=>{
 const setting={basis:"CALENDAR",startMonth:1,durationMonths:6} as const;
 assert.equal(cycleForDate("2026-06-30","2026-07-01",setting),null);
 assert.equal(cyclesThrough("2026-08-01","2026-07-01",setting).length,1);
 assert.equal(scheduledAccrualDates("2026-01-01","2026-03-31","2026-07-01","MONTHLY_FIRST_DAY").length,0);
});
test("asignación posterior y contratos terminados acotan el ciclo visible",()=>{
 const setting={basis:"CALENDAR",startMonth:4,durationMonths:3} as const;
 const c=cycleForDate("2026-07-15","2026-05-12",setting,"2026-07-10","2026-08-03");
 assert.equal(c?.start,"2026-07-01");
 assert.equal(c?.visibleFrom,"2026-07-10");
 assert.equal(c?.visibleTo,"2026-08-03");
 assert.equal(cycleForDate("2026-09-01","2026-05-12",setting,"2026-07-10","2026-08-03"),null);
});
