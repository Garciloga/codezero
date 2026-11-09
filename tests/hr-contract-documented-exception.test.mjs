import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const read=p=>readFileSync(p,"utf8");
const sql=read("supabase/migrations/20261109160000_hr_contract_reconciliation_documented_exception.sql");
const integrity=read("supabase/migrations/20261109161000_hr_documented_exception_atomic_integrity.sql");
const approvedGuard=read("supabase/migrations/20261109162000_hr_reconciliation_approved_compensation_guard.sql");
const route=read("app/api/hr/employee-contracts/route.ts");
const page=read("app/teams/[organizationId]/person/[userId]/contracts/page.tsx");
const impact=read("app/teams/[organizationId]/person/[userId]/contracts/contract-boundary-impact.tsx");
const qa=read("tests/sql/hr-contract-document-exception-qa.sql");

test("exception is a separate terminal disposition, not an applied date correction",()=>{
 assert.match(sql,/DOCUMENTED_EXCEPTION/);
 assert.match(sql,/PRESERVE_ORIGINAL_DATE/);
 assert.match(sql,/originalDatePreserved',true/);
 assert.match(sql,/legalCertificationProvided',false/);
 assert.match(sql,/hr_contract_reconciliation_final_dispositions/);
 assert.match(sql,/HR_RECON_FINAL_DISPOSITION_IMMUTABLE/);
 assert.doesNotMatch(sql,/update public\.hr_employee_contracts/);
 assert.doesNotMatch(sql,/update public\.tt_work_sessions/);
 assert.doesNotMatch(sql,/update public\.leave_ledger_entries/);
 assert.doesNotMatch(sql,/update public\.tt_time_punches_raw/);
});
test("only independent owner and latest evidence can document exception",()=>{
 assert.match(sql,/v_owner<>'owner'/);
 assert.match(sql,/p_actor=v_case\.requested_by/);
 assert.match(sql,/v_case\.status<>'OPEN'/);
 assert.match(sql,/v_evidence\.id<>p_evidence/);
 assert.match(sql,/HR_RECON_FINAL_EVIDENCE_STALE/);
 assert.match(sql,/HR_RECON_FINAL_INDEPENDENT_OWNER_REQUIRED/);
 assert.match(sql,/HR_RECON_FINAL_HASH_INVALID/);
 assert.match(sql,/HR_RECON_FINAL_READINESS_MISMATCH/);
});
test("no terminal exception with unfinished reviews, unpaid proposals or safe date retry",()=>{
 assert.match(sql,/PENDING_ACTIONS/);
 assert.match(sql,/PENDING_REVIEW/);
 assert.match(sql,/PENDING_APPLICATION/);
 assert.match(sql,/UNAPPLIED_PROPOSALS/);
 assert.match(sql,/SAFE_RETRY_OR_REVIEW_REQUIRED/);
 assert.match(sql,/SAFE_DATE_CHANGE_BLOCKED/);
 assert.match(sql,/RECORDED_WORK_BEFORE_NEW_HIRE_DATE/);
 assert.match(sql,/CONTRACT_DOCUMENTS_REQUIRE_LEGAL_REVIEW/);
 assert.match(sql,/a\.decision='APPROVE'/);
 assert.match(sql,/hr_contract_leave_compensation_applications/);
 assert.match(sql,/hr_contract_attendance_compensation_applications/);
});
test("case and disposition must be committed atomically and are append-only",()=>{
 assert.match(integrity,/HR_RECON_EXCEPTION_DISPOSITION_REQUIRED/);
 assert.match(integrity,/deferrable initially deferred/);
 assert.match(integrity,/HR_RECON_FINAL_CASE_NOT_CLOSED/);
 assert.match(integrity,/hr_recon_final_case_must_close/);
 assert.match(sql,/hr_recon_final_disposition_no_truncate/);
 assert.match(sql,/enable row level security/);
 assert.match(sql,/revoke all on public\.hr_contract_reconciliation_final_dispositions from public,anon,authenticated/);
 assert.match(sql,/grant execute on function public\.hr_document_contract_reconciliation_exception/);
});
test("dossier clearly separates open and documented cases with explicit approval",()=>{
 assert.match(route,/if\(action==="document_exception"\)/);
 assert.match(route,/session\.membership\.role!=="owner"/);
 assert.match(route,/confirmed!=="on"/);
 assert.match(route,/hr_document_contract_reconciliation_exception/);
 assert.match(route,/\.eq\("employee_user_id",userId\)/);
 assert.match(page,/documentedCases=reconciliation\.filter/);
 assert.match(page,/Excepciones laborales documentadas/);
 assert.match(page,/disposition_sha256/);
 assert.match(page,/mayDocumentException=\{context\.membership\.role==="owner"/);
 assert.match(impact,/name="confirm_preserve_original"/);
 assert.match(impact,/name="exception_note"/);
 assert.match(impact,/Registrar excepción administrativa definitiva/);
});
test("legacy reject and safe retry cannot close approved compensation without disposition",()=>{
 assert.match(approvedGuard,/COMPENSATION_DISPOSITION_REQUIRED/);
 assert.match(approvedGuard,/p_resolution='RETRY_SAFE'/);
 assert.match(approvedGuard,/a.decision='APPROVE'/);
 assert.match(approvedGuard,/return jsonb_build_object/);
 assert.match(route,/compensation_disposition_required/);
 assert.match(route,/\.eq\("employee_user_id",userId\)\.eq\("id",caseId\)/);
 assert.match(read("tests/sql/hr-contract-attendance-compensation-qa.sql"),
   /QA_APPROVED_COMPENSATION_CASE_REJECTED/);
 assert.match(read("tests/sql/hr-contract-attendance-compensation-qa.sql"),
   /QA_COMPENSATED_DATE_RETRY_ALLOWED/);
});
test("QA rollback validates direct bypass rejection, forged hash, replay and preservation",()=>{
 assert.match(qa,/HR_RECON_EXCEPTION_DISPOSITION_REQUIRED/);
 assert.match(qa,/HR_RECON_FINAL_HASH_INVALID/);
 assert.match(qa,/PENDING_ACTIONS/);
 assert.match(qa,/DOCUMENTED_EXCEPTION/);
 assert.match(qa,/QA_HISTORIC_SESSIONS_CHANGED/);
 assert.match(qa,/QA_FINAL_DECISION_NOT_IMMUTABLE/);
 assert.match(qa,/set constraints public\.hr_recon_final_case_must_close immediate/);
 assert.match(qa,/rollback;/);
});
