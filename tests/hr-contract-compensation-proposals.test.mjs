import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const read=(p)=>readFileSync(p,"utf8");
const sql=read("supabase/migrations/20261109142000_hr_contract_compensation_proposals.sql");
const validation=read("supabase/migrations/20261109143000_hr_compensation_proposal_integrity.sql");
const digestFix=read("supabase/migrations/20261109144000_hr_compensation_digest_numeric_scale.sql");
const route=read("app/api/hr/employee-contracts/route.ts");
const page=read("app/teams/[organizationId]/person/[userId]/contracts/page.tsx");
const ui=read("app/teams/[organizationId]/person/[userId]/contracts/contract-boundary-impact.tsx");

test("compensation proposals are immutable, scoped, and never post to legacy ledgers",()=>{
 assert.match(sql,/create table public\.hr_contract_compensation_proposals/);
 assert.match(sql,/foreign key\(organization_id,case_id,evidence_id\)/);
 assert.match(sql,/HR_COMPENSATION_PROPOSAL_IMMUTABLE/);
 assert.match(sql,/hr_compensation_proposals_no_truncate/);
 assert.match(sql,/enable row level security/);
 assert.match(sql,/revoke all on public\.hr_contract_compensation_proposals from public,anon,authenticated/);
 assert.doesNotMatch(sql,/insert into public\.leave_ledger_entries/);
 assert.doesNotMatch(sql,/insert into public\.tt_retroactive_adjustments/);
 assert.match(sql,/requiresSeparateApproval',true/);
 assert.match(sql,/postingAllowed',false/);
});
test("proposal requires scoped latest evidence, a pending case and adjustment-required review",()=>{
 assert.match(sql,/v_case.status<>'OPEN'/);
 assert.match(sql,/v_latest_evidence<>p_evidence/);
 assert.match(sql,/v_review.decision<>'ADJUSTMENT_REQUIRED'/);
 assert.match(sql,/HR_COMPENSATION_BUCKET_OUTSIDE_BOUNDARY/);
 assert.match(sql,/HR_COMPENSATION_DAY_HAS_NO_EVIDENCE/);
 assert.match(sql,/HR_COMPENSATION_DAY_OUTSIDE_BOUNDARY/);
 assert.match(sql,/on conflict\(organization_id,case_id,evidence_id,proposal_sha256\)/);
});
test("direct service writes verify user and case, latest review, bucket and tamper-proof digest",()=>{
 assert.match(validation,/foreign key\(organization_id,case_id,evidence_id,review_id\)/);
 assert.match(validation,/HR_COMPENSATION_WRONG_EMPLOYEE/);
 assert.match(validation,/HR_COMPENSATION_EVIDENCE_STALE/);
 assert.match(validation,/HR_COMPENSATION_REVIEW_REQUIRED/);
 assert.match(validation,/HR_COMPENSATION_PROPOSAL_HASH_INVALID/);
 assert.match(validation,/HR_COMPENSATION_NO_ATTENDANCE_EVIDENCE/);
 assert.match(digestFix,/p_delta_units::numeric\(12,4\)/);
});
test("tenant-scoped browser action never bypasses review or posts ledger",()=>{
 assert.match(route,/if\(action==="propose_adjustment"\)/);
 assert.match(route,/hr_propose_contract_compensation/);
 assert.match(route,/\.eq\("employee_user_id",userId\)\.eq\("id",caseId\)/);
 assert.match(route,/p_actor:session\.user\.id/);
 assert.match(route,/isTrustedBrowserRequest/);
 assert.doesNotMatch(route,/\.insert\(\{.*leave_ledger_entries/);
});
test("proposals become visible in the expediente and require explicit intent",()=>{
 assert.match(page,/hr_contract_compensation_proposals/);
 assert.match(page,/Propuestas de conciliación y aplicaciones/);
 assert.match(page,/proposalRows\.filter/);
 assert.match(ui,/reviewed\("REVIEW_LEAVE_LEDGER_COMPENSATION"\)/);
 assert.match(ui,/reviewed\("REVIEW_ATTENDANCE_ADJUSTMENTS"\)/);
 assert.match(ui,/name="delta_units"/);
 assert.match(ui,/name="delta_minutes"/);
 assert.match(ui,/name="compensation_reason"/);
 assert.match(ui,/Guardar propuesta, sin contabilizar/);
});
