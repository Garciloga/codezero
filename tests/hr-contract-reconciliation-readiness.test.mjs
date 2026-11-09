import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const read=p=>readFileSync(p,"utf8");
const sql=read("supabase/migrations/20261109155000_hr_reconciliation_closure_readiness_preview.sql");
const route=read("app/api/hr/employee-contracts/boundary/route.ts");
const comp=read("app/teams/[organizationId]/person/[userId]/contracts/contract-boundary-impact.tsx");
const qa=read("tests/sql/hr-contract-attendance-compensation-qa.sql");

test("readiness is private, read-only and prohibits automatic finalization",()=>{
 assert.match(sql,/hr_preview_contract_reconciliation_readiness/);
 assert.match(sql,/v_role not in \('owner','admin'\)/);
 assert.match(sql,/revoke all on function public\.hr_preview_contract_reconciliation_readiness/);
 assert.match(sql,/autoFinalizationAllowed',false/);
 assert.match(sql,/legalCertificationProvided',false/);
 assert.match(sql,/historyRewriteAllowed',false/);
 assert.doesNotMatch(sql,/update public\.hr_employee_contracts/);
 assert.doesNotMatch(sql,/update public\.hr_contract_reconciliation_cases/);
 assert.doesNotMatch(sql,/update public\.leave_ledger_entries/);
});
test("each reviewed adjustment must have independent approval and applied journal or retroactive entry",()=>{
 assert.match(sql,/REVIEW_LEAVE_LEDGER_COMPENSATION/);
 assert.match(sql,/REVIEW_ATTENDANCE_ADJUSTMENTS/);
 assert.match(sql,/a\.decision='APPROVE'/);
 assert.match(sql,/hr_contract_leave_compensation_applications/);
 assert.match(sql,/hr_contract_attendance_compensation_applications/);
 assert.match(sql,/v_posted<>v_total/);
 assert.match(sql,/UNPOSTED_PROPOSALS/);
 assert.match(sql,/REVIEW_PENDING/);
});
test("employment evidence with earlier work or signed documents remains a legal-review blocker",()=>{
 assert.match(sql,/CONTRACT_DOCUMENTS_REQUIRE_LEGAL_REVIEW/);
 assert.match(sql,/RECORDED_WORK_BEFORE_NEW_HIRE_DATE/);
 assert.match(sql,/v_case\.proposed_start>v_case\.old_start/);
 assert.match(sql,/SAFE_DATE_CHANGE_BLOCKED/);
 assert.match(sql,/hr_correct_first_contract_start/);
 assert.match(sql,/p_actor,v_case\.proposed_start/);
});
test("dossier shows live private closure checklist, not a false completion claim",()=>{
 assert.match(route,/hr_preview_contract_reconciliation_readiness/);
 assert.match(route,/return response\(\{\.\.\.data,closure:readiness\}\)/);
 assert.match(route,/\.eq\("employee_user_id",employeeUserId\)/);
 assert.match(comp,/Estado de conciliación y requisitos de cierre/);
 assert.match(comp,/No se realizará automáticamente|no se realizará automáticamente/);
 assert.match(comp,/value\.closure\.issues/);
 assert.match(qa,/CLOSURE_READINESS_DID_NOT_BLOCK_UNPOSTED_PROPOSALS/);
});
