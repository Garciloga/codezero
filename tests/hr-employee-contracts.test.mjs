import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {isoDate,inEmploymentWindow,clippedEmploymentWindow,parseContractInput} from "../lib/hr/employee-contracts.ts";

test("fecha real: rechaza 29 de febrero en año no bisiesto",()=>{
 assert.equal(isoDate("2026-02-29"),false);
 assert.equal(isoDate("2028-02-29"),true);
});
test("no genera ventanas de tiempo antes del ingreso ni después de la baja",()=>{
 assert.equal(inEmploymentWindow("2026-06-30","2026-07-01",null),false);
 assert.equal(inEmploymentWindow("2026-07-01","2026-07-01",null),true);
 assert.equal(inEmploymentWindow("2026-07-15","2026-07-01","2026-07-14"),false);
 assert.deepEqual(clippedEmploymentWindow("2026-01-01","2026-12-31","2026-07-01",null),
   {start:"2026-07-01",end:"2026-12-31"});
 assert.deepEqual(clippedEmploymentWindow("2026-01-01","2026-06-30","2026-07-01",null),null);
 assert.deepEqual(clippedEmploymentWindow("2026-01-01","2026-12-31","2026-07-01","2026-08-30"),
   {start:"2026-07-01",end:"2026-08-30"});
});
function form(fields={}){
 const d=new FormData();
 for(const [k,v] of Object.entries({start_date:"2026-07-01",effective_date:"2026-07-01",
   contract_type:"INDEFINITE",job_title:"Especialista de producto",
   country_code:"MX",working_days:"1,2,3,4,5",...fields})) d.set(k,String(v));
 return d;
}
test("contrato con fecha de inicio y puesto es válido",()=>{
 const r=parseContractInput(form(),"create");
 assert.equal(r.jobTitle,"Especialista de producto");
 assert.equal(r.startDate,"2026-07-01");
 assert.equal(r.hoursPerWeek,null);
 assert.deepEqual(r.workingDays,[1,2,3,4,5]);
});
test("cambio de condiciones necesita fecha efectiva dentro del contrato",()=>{
 assert.throws(()=>parseContractInput(form({change_type:"PROMOTION",effective_date:"2026-06-01"}),"conditions"),/INVALID_EFFECTIVE_DATE/);
 assert.equal(parseContractInput(form({change_type:"PROMOTION",effective_date:"2026-08-01"}),"conditions").changeType,"PROMOTION");
});
test("no acepta fin anterior al ingreso ni jornada no válida",()=>{
 assert.throws(()=>parseContractInput(form({end_date:"2026-06-01"}),"create"),/INVALID_CONTRACT_DATES/);
 assert.throws(()=>parseContractInput(form({working_days:"0,8"}),"create"),/INVALID_WORKING_DAYS/);
 assert.throws(()=>parseContractInput(form({hours_per_week:"81"}),"create"),/INVALID_HOURS/);
});
test("barreras de acceso y archivos privados se mantienen en el código",()=>{
 const base="app/api/hr/employee-contracts/";
 const upload=readFileSync(base+"route.ts","utf8");
 const download=readFileSync(base+"document/route.ts","utf8");
 const migration=readFileSync("supabase/migrations/20261109110000_hr_employee_contracts_timeline.sql","utf8");
 const attendance=readFileSync("lib/time-tracking/server.ts","utf8");
 assert.match(upload,/isTrustedBrowserRequest/);
 assert.match(upload,/session\.manager/);
 assert.match(upload,/organization_id/);
 assert.match(download,/contract\.user_id!==session\.user\.id&&!session\.manager/);
 assert.match(download,/createSignedUrl\(doc\.object_path,60/);
 assert.match(migration,/enable row level security/g);
 assert.match(migration,/values \(\x27hr-employee-contracts\x27,\x27hr-employee-contracts\x27,false/); // bucket privado
 assert.match(attendance,/readEmploymentGuard/);
 const employment=readFileSync("lib/hr/employment-window-server.ts","utf8");
 assert.match(employment,/HR_EMPLOYMENT_WINDOW_UNAVAILABLE/);
});
