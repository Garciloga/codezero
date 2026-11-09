import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const read=(path)=>readFileSync(path,"utf8");
const tableSql=read("supabase/migrations/20261109130000_hr_reconciliation_evidence_snapshot.sql");
const lockSql=read("supabase/migrations/20261109125000_hr_approved_timecard_write_protection.sql");
const route=read("app/api/hr/employee-contracts/route.ts");
const page=read("app/teams/[organizationId]/person/[userId]/contracts/page.tsx");

test("reconciliation evidence is append-only and tenant-scoped",()=>{
 assert.match(tableSql,/create table public\.hr_contract_reconciliation_evidence/);
 assert.match(tableSql,/foreign key\(organization_id,case_id\)/);
 assert.match(tableSql,/enable row level security/);
 assert.match(tableSql,/revoke all on public\.hr_contract_reconciliation_evidence from public,anon,authenticated/);
 assert.match(tableSql,/hr_recon_evidence_no_truncate/);
 assert.match(tableSql,/HR_RECON_EVIDENCE_IMMUTABLE/);
 assert.match(tableSql,/unique\(organization_id,case_id,evidence_sha256\)/);
});
test("reconciliation captures only evidence, without mutating protected historical data",()=>{
 assert.match(tableSql,/hr_preview_contract_correction_impact\(/);
 assert.match(tableSql,/sha256\(convert_to\(v_snapshot::text,'UTF8'\)\)/);
 assert.match(tableSql,/REVIEW_LEAVE_LEDGER_COMPENSATION/);
 assert.match(tableSql,/REVIEW_ATTENDANCE_ADJUSTMENTS/);
 assert.match(tableSql,/PRESERVE_APPROVALS_AND_LOCKED_PERIODS/);
 assert.match(tableSql,/historyRewriteAllowed',false/);
 assert.doesNotMatch(tableSql,/update public\.leave_ledger_entries/);
 assert.doesNotMatch(tableSql,/delete from public\.tt_time_punches_raw/);
 assert.match(tableSql,/grant execute on function public\.hr_capture_contract_reconciliation_evidence/);
});
test("DB protects calculated cards, hours distributions and projects after approval",()=>{
 assert.match(lockSql,/hr_timecard_approved_immutable/);
 assert.match(lockSql,/hr_timecard_buckets_approved_immutable/);
 assert.match(lockSql,/hr_timecard_allocations_approved_immutable/);
 assert.match(lockSql,/SUPERVISOR_APPROVED/);
 assert.match(lockSql,/TIMESHEET_APPROVED_REQUIRES_REJECTION/);
 assert.match(lockSql,/for share/);
});
test("case capture is restricted to a manager-scoped employee contract",()=>{
 assert.match(route,/\["create","conditions","upload","correct_start","preview_start","resolve_case","capture_case","review_action","propose_adjustment","authorize_compensation","post_leave_compensation","post_attendance_compensation","document_exception"\]/);
 assert.match(route,/if\(action==="capture_case"\)/);
 assert.match(route,/\.eq\("organization_id",org\)\.eq\("contract_id",contractId\)/);
 assert.match(route,/hr_capture_contract_reconciliation_evidence/);
 assert.match(route,/isTrustedBrowserRequest/);
 assert.match(route,/session\.manager/);
});
test("private UI shows the evidence and requires a review note",()=>{
 assert.match(page,/canManage\?db\.from\("hr_contract_reconciliation_evidence"\)/);
 assert.match(page,/name="review_note"/);
 assert.match(page,/name="action" value="capture_case"/);
 assert.match(page,/e\.evidence_sha256/);
 assert.match(page,/recommendedActions/);
});
