import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=p=>readFileSync(p,"utf8");
const sql=read("supabase/migrations/20261109153000_hr_contract_attendance_compensation_application.sql");
const uniqueSql=read("supabase/migrations/20261109154000_hr_attendance_single_source_card_guard.sql");
const qa=read("tests/sql/hr-contract-attendance-compensation-qa.sql");
const route=read("app/api/hr/employee-contracts/route.ts");
const opts=read("app/api/hr/employee-contracts/attendance-options/route.ts");
const comp=read("app/teams/[organizationId]/person/[userId]/contracts/attendance-compensation-apply.tsx");
const page=read("app/teams/[organizationId]/person/[userId]/contracts/page.tsx");

test("retroactive records are append-only, tenant-scoped and tied to independent owner authorization",()=>{
 assert.match(sql,/create table public\.hr_contract_attendance_compensation_applications/);
 assert.match(sql,/foreign key\(organization_id,proposal_id\)/);
 assert.match(sql,/unique\(organization_id,proposal_id\)/);
 assert.match(sql,/unique\(organization_id,case_id,timecard_id,bucket\)/);
 assert.match(sql,/hr_tt_comp_app_no_truncate/);
 assert.match(sql,/hr_tt_guard_applied_retroactive/);
 assert.match(sql,/HR_TT_COMP_RETROACTIVE_IMMUTABLE/);
 assert.match(sql,/v_auth\.decided_by<>p_actor/);
 assert.match(sql,/p_actor=v_prop\.proposed_by or p_actor=v_case\.requested_by/);
 assert.match(sql,/EVIDENCE_STALE/);
 assert.match(sql,/REVIEW_STALE/);
});
test("compensation is a new minutes-only adjustment in a later active OPEN period",()=>{
 assert.match(sql,/v_source\.status not in \('LOCKED','EXPORTED'\)/);
 assert.match(sql,/v_target\.status<>'OPEN'/);
 assert.match(sql,/v_target\.starts_on<=v_source\.ends_on/);
 assert.match(sql,/current_date not between v_target\.starts_on and v_target\.ends_on/);
 assert.match(sql,/delta_amount_cents,reason,created_by,exported/);
 assert.match(sql,/v_prop\.delta_minutes,null/);
 assert.match(sql,/payrollUnaffected',true/);
 assert.doesNotMatch(sql,/update public\.tt_time_punches_raw/);
 assert.doesNotMatch(sql,/update public\.tt_calculated_timecards/);
 assert.doesNotMatch(sql,/insert into public\.payroll/);
});
test("source timecard and category must be grounded, negative category cannot go below zero",()=>{
 assert.match(sql,/CATEGORY_NOT_IN_ORIGINAL_CARD/);
 assert.match(sql,/v_original_minutes\+v_adjusted_minutes\+v_prop\.delta_minutes<0/);
 assert.match(sql,/INSUFFICIENT_CATEGORY_MINUTES/);
 assert.match(sql,/DAY_CATEGORY_ALREADY_RECONCILED/);
 assert.match(sql,/pg_advisory_xact_lock/);
 assert.match(uniqueSql,/UNIQUE_SOURCE_CARD_REQUIRED/);
 assert.match(uniqueSql,/count\(\*\) from public\.tt_calculated_timecards/);
});
test("browser posting validates owner, case and exact proposal before RPC",()=>{
 assert.match(route,/if\(action==="post_attendance_compensation"\)/);
 assert.match(route,/session\.membership\.role!=="owner"/);
 assert.match(route,/explicit!=="on"/);
 assert.match(route,/hr_apply_contract_attendance_compensation/);
 assert.match(route,/\.eq\("employee_user_id",userId\)\.eq\("id",caseId\)/);
 assert.match(route,/\.eq\("kind","ATTENDANCE_MINUTES"\)\.eq\("id",proposalId\)/);
 assert.match(route,/isTrustedBrowserRequest/);
});
test("read-only options list returns only current open periods and actual pay buckets",()=>{
 assert.match(opts,/session\.membership\.role!=="owner"/);
 assert.match(opts,/consumeRateLimit/);
 assert.match(opts,/no-store/);
 assert.match(opts,/\.eq\("employee_user_id",employeeUserId\)/);
 assert.match(opts,/\.eq\("proposal_id",proposalId\)/);
 assert.match(opts,/\.eq\("work_date_local",proposal\.attendance_date\)/);
 assert.match(opts,/\.gt\("minutes",0\)/);
 assert.match(opts,/p\.starts_on<=today&&p\.ends_on>=today/);
 assert.match(opts,/UNIQUE_SOURCE_CARD_REQUIRED/);
});
test("employee dossier requires explicit confirmation and reveals immutable applied adjustment",()=>{
 assert.match(page,/hr_contract_attendance_compensation_applications/);
 assert.match(page,/AttendanceCompensationApply/);
 assert.match(page,/retroactive_adjustment_id/);
 assert.match(page,/attendanceRows\.filter/);
 assert.match(comp,/Consultar categorías y periodos elegibles/);
 assert.match(comp,/name="target_period_id"/);
 assert.match(comp,/name="pay_bucket"/);
 assert.match(comp,/name="confirm_apply_attendance"/);
 assert.match(comp,/name="action" value="post_attendance_compensation"/);
 assert.match(comp,/Aplicar ajuste retroactivo autorizado/);
});
test("transactional fixture verifies no payroll, immutable originals, and rollback",()=>{
 assert.match(qa,/INSUFFICIENT_CATEGORY_MINUTES/);
 assert.match(qa,/CATEGORY_NOT_IN_ORIGINAL_CARD/);
 assert.match(qa,/ALREADY_APPLIED/);
 assert.match(qa,/HR_TT_COMP_RETROACTIVE_IMMUTABLE/);
 assert.match(qa,/delta_amount_cents is null/);
 assert.match(qa,/rollback;/);
});
