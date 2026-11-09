import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const read=(path)=>readFileSync(path,"utf8");
const sql=read("supabase/migrations/20261109121000_hr_reconciliation_case_resolution.sql");
const offlineSql=read("supabase/migrations/20261109122000_hr_offline_punch_lock_guard.sql");
const allSourcesSql=read("supabase/migrations/20261109134000_hr_all_sources_approved_punch_guard.sql");
const caseRoute=read("app/api/hr/employee-contracts/route.ts");
const card=read("app/teams/[organizationId]/person/[userId]/contracts/page.tsx");
const punches=read("app/api/v1/punches/route.ts");
const human=read("app/asistencia/api.ts");

test("conciliación: rechazo con motivo y reintento seguro",()=>{
 assert.match(sql,/p_resolution not in \('REJECT','RETRY_SAFE'\)/);
 assert.match(sql,/HR_CONTRACT_ADMIN_REQUIRED/);
 assert.match(sql,/status','REVIEW_REQUIRED'/);
 assert.match(sql,/p_note,false\)/);
 assert.match(sql,/RECONCILIATION_APPLIED/);
 assert.match(sql,/RECONCILIATION_REJECTED/);
 assert.match(sql,/revoke all on function public.hr_process_contract_reconciliation_case/);
});
test("solo admin ve y procesa los casos del expediente",()=>{
 assert.match(card,/canManage&&pendingCases.length>0/);
 assert.match(card,/name="resolution" value="RETRY_SAFE"/);
 assert.match(card,/name="resolution" value="REJECT"/);
 assert.match(caseRoute,/session\.manager/);
 assert.match(caseRoute,/hr_process_contract_reconciliation_case/);
 assert.match(caseRoute,/note\.length<10/);
});
test("captura offline y API bloquean antes de tocar fichajes",()=>{
 assert.match(punches,/readEmploymentGuard\(admin,a\.org,ctx\.employee\)/);
 assert.match(punches,/employment\.covers\(day\)/);
 assert.match(punches,/periodEditBlocker\(admin,a\.org,employeeId,day,ctx\.employee\.branch_id\)/);
 assert.match(offlineSql,/new\.source not in \('DEVICE','CORRECTION'\)/);
 assert.match(offlineSql,/PERIOD_LOCKED/);
 assert.match(offlineSql,/TIMESHEET_APPROVED_REQUIRES_REJECTION/);
 assert.match(offlineSql,/hr_user_punch_approved_period_guard/);
});
test("mensajes claros sin propiedades duplicadas en API de asistencia",()=>{
 assert.equal((human.match(/PERIOD_LOCKED:/g)||[]).length,1);
 assert.match(human,/PUNCH_OUTSIDE_EMPLOYMENT_CONTRACT/);
 assert.match(human,/EMPLOYMENT_PERIOD_GUARD_UNAVAILABLE/);
});

test("KIOSK and SYSTEM_AUTO_CLOSE cannot bypass an approved or closed attendance period",()=>{
 assert.match(allSourcesSql,/if new\.verdict is distinct from 'ACCEPTED'/);
 assert.doesNotMatch(allSourcesSql,/new\.source not in/);
 assert.match(allSourcesSql,/TIMESHEET_APPROVED_REQUIRES_REJECTION/);
 assert.match(allSourcesSql,/PERIOD_LOCKED/);
 assert.match(allSourcesSql,/create or replace function codezero_private\.hr_guard_user_punch_into_approved_period/);
});
