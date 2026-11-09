import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=path=>readFileSync(path,"utf8");
const sql=read("supabase/migrations/20261109123000_hr_timesheet_supervisor_reopen.sql");
const route=read("app/api/v1/payroll-periods/[id]/signoff/route.ts");
const ui=read("app/asistencia/sign-period.tsx");
test("solo managers y supervisores distintos del empleado reabren hojas aprobadas",()=>{
 assert.match(sql,/role_name not in \('owner','admin','manager','supervisor'\)/);
 assert.match(sql,/actor_employee=p_employee/);
 assert.match(sql,/old_row\.status<>'SUPERVISOR_APPROVED'/);
 assert.match(sql,/period_status in \('LOCKED','EXPORTED'\)/);
 assert.match(sql,/TIMESHEET_SELF_REOPEN_FORBIDDEN/);
});
test("reapertura retira firma, preserva tarjetas y audita en misma transacción",()=>{
 assert.match(sql,/status='REJECTED',supervisor_id=null,supervisor_approved_at=null/);
 assert.match(sql,/employee_signed_at=null,employee_signature_sha256=null/);
 assert.match(sql,/insert into public\.tt_punch_audit_logs/);
 assert.doesNotMatch(sql,/delete from public\.tt_time_punches_raw/);
 assert.doesNotMatch(sql,/delete from public\.tt_calculated_timecards/);
 assert.match(sql,/grant execute on function public\.tt_reopen_approved_period_for_correction/);
});
test("no se vuelve a aprobar hoja reabierta sin firma nueva",()=>{
 assert.match(route,/SUPERVISOR_REOPEN/);
 assert.match(route,/body\.comment\.trim\(\)\.length<10/);
 assert.match(route,/tt_reopen_approved_period_for_correction/);
 assert.match(route,/cur\?\.status==="SUPERVISOR_APPROVED"/);
 assert.match(route,/cur\?\.status==="REJECTED"/);
 assert.match(route,/EMPLOYEE_REVIEW_REQUIRED/);
});
test("la interfaz permite al supervisor reabrir y al empleado firmar de nuevo",()=>{
 assert.match(ui,/onClick=\{\(\)=>act\("SUPERVISOR_REOPEN"\)\}/);
 assert.match(ui,/Reabrir con motivo/);
 assert.match(ui,/Revisa tus horas y vuelve a firmar/);
});
