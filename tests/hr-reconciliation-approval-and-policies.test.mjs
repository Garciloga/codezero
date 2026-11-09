import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const root="supabase/migrations/";
const caseSql=readFileSync(root+"20261109114000_hr_contract_reconciliation_queue.sql","utf8");
const correctionSql=readFileSync(root+"20261109115000_hr_approved_timesheet_correction_guard.sql","utf8");
const patchSql=readFileSync(root+"20261109115100_hr_approved_timesheet_guard_null_period_fix.sql","utf8");
const assignmentSql=readFileSync(root+"20261109120000_hr_policy_assignment_hire_guard.sql","utf8");
test("las conciliaciones se registran por contrato y se evita un caso duplicado",()=>{
 assert.match(caseSql,/create table public\.hr_contract_reconciliation_cases/);
 assert.match(caseSql,/where status='OPEN'/);
 assert.match(caseSql,/on conflict\(organization_id,contract_id,proposed_start\)/);
 assert.match(caseSql,/caseId/);
 assert.match(caseSql,/HR_RECON_IMMUTABLE_HISTORY/);
 assert.match(caseSql,/revoke all on public\.hr_contract_reconciliation_cases/);
});
test("un contrato en conciliación no reescribe fichajes ni ledger",()=>{
 const change=caseSql.slice(caseSql.indexOf("if review_required then"));
 assert.match(change,/return jsonb_build_object\('status','REVIEW_REQUIRED'/);
 const beforeReview=change.slice(0,change.indexOf("return jsonb_build_object('status','REVIEW_REQUIRED'"));
 assert.doesNotMatch(beforeReview,/update public\.tt_calculated_timecards/);
 assert.doesNotMatch(beforeReview,/update public\.leave_ledger_entries/);
});
test("una corrección de fichaje no altera periodos cerrados o aprobados",()=>{
 const review=readFileSync("app/api/v1/punches/correction-request/[id]/review/route.ts","utf8");
 const server=readFileSync("lib/time-tracking/server.ts","utf8");
 const lock=readFileSync("lib/time-tracking/period-lock.ts","utf8");
 assert.match(review,/await periodEditBlocker\(/);
 assert.match(lock,/SUPERVISOR_APPROVED/);
 assert.match(lock,/LOCKED/);
 assert.match(lock,/EXPORTED/);
 assert.match(server,/TIMESHEET_APPROVED_REQUIRES_REJECTION/);
 assert.match(correctionSql,/hr_correction_approved_period_guard/);
 assert.match(patchSql,/active_period_id is null then return new/);
 assert.match(patchSql,/TIMESHEET_APPROVED_REQUIRES_REJECTION/);
});
test("la DB impide nuevas asignaciones de políticas antes del contrato",()=>{
 assert.match(assignmentSql,/hr_leave_assignment_hire_guard/);
 assert.match(assignmentSql,/hr_tracking_assignment_hire_guard/);
 assert.match(assignmentSql,/HR_ASSIGNMENT_BEFORE_CONTRACT_START/);
 assert.match(assignmentSql,/c\.contract_status<>'DRAFT'/);
});
test("expediente muestra conciliaciones solo a administradores",()=>{
 const view=readFileSync("app/teams/[organizationId]/person/[userId]/contracts/page.tsx","utf8");
 assert.match(view,/canManage\?db\.from\("hr_contract_reconciliation_cases"\)/);
 assert.match(view,/canManage&&pendingCases\.length>0/);
});
