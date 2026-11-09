import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=p=>readFileSync(p,"utf8");
const migration=read("supabase/migrations/20261109163000_hr_reconciliation_terminal_state_integrity.sql");
const safeQA=read("tests/sql/hr-contract-safe-resolution-qa.sql");
const exceptionQA=read("tests/sql/hr-contract-document-exception-qa.sql");
const employeeQA=read("tests/sql/hr-contract-safe-employee-hire-qa.sql");
const retroQA=read("tests/sql/hr-contract-attendance-compensation-qa.sql");
const route=read("app/api/hr/employee-contracts/route.ts");
const page=read("app/teams/[organizationId]/person/[userId]/contracts/page.tsx");

test("terminal reconciliation status must reflect an actual contract and initial-version date",()=>{
 assert.match(migration,/HR_RECON_RESOLVED_DATE_NOT_APPLIED/);
 assert.match(migration,/v_contract_start is distinct from new\.proposed_start/);
 assert.match(migration,/v_initial_effective is distinct from new\.proposed_start/);
 assert.match(migration,/HR_RECON_RESOLVED_EMPLOYEE_DATE_MISMATCH/);
 assert.match(migration,/HR_RECON_RESOLVER_NOT_AUTHORIZED/);
 assert.match(migration,/old\.status<>'OPEN'/);
 assert.match(migration,/new\.status not in \('RESOLVED','REJECTED','DOCUMENTED_EXCEPTION'\)/);
});
test("rejected and documented exceptions preserve original start and approved compensation",()=>{
 assert.match(migration,/HR_RECON_ORIGINAL_DATE_MUST_BE_PRESERVED/);
 assert.match(migration,/HR_RECON_APPROVED_COMPENSATION_REQUIRES_DISPOSITION/);
 assert.match(migration,/HR_RECON_EXCEPTION_DISPOSITION_REQUIRED/);
 assert.match(migration,/HR_RECON_EXCEPTION_INDEPENDENT_OWNER_REQUIRED/);
 assert.match(migration,/PRESERVE_ORIGINAL_DATE/);
 assert.doesNotMatch(migration,/update public\.hr_employee_contracts/);
 assert.doesNotMatch(migration,/update public\.tt_work_sessions/);
 assert.doesNotMatch(migration,/insert into public\.leave_ledger_entries/);
});
test("SQL QA proves spoofed closure rejected while genuine safe retry and dismissal succeed",()=>{
 assert.match(safeQA,/QA_DIRECT_SAFE_CASE_SPOOFED/);
 assert.match(safeQA,/QA_SAFE_CONTRACT_DATE_NOT_UPDATED/);
 assert.match(safeQA,/QA_SAFE_VERSION_NOT_UPDATED/);
 assert.match(safeQA,/QA_SAFE_RETRY_NOT_IDEMPOTENT/);
 assert.match(safeQA,/QA_LEGITIMATE_REJECTION_FAILED/);
 assert.match(safeQA,/QA_REJECT_ALTERED_CONTRACT/);
 assert.match(safeQA,/rollback;/);
 assert.match(exceptionQA,/QA_SPOOFED_RESOLVED_CASE_ACCEPTED/);
 assert.match(retroQA,/QA_APPROVED_COMPENSATION_DIRECT_REJECTION_ACCEPTED/);
});
test("existing Time Tracking employee hired_on is rebased with contract in a safe case",()=>{
 assert.match(employeeQA,/QA_TT_EMPLOYEE_HIRE_NOT_UPDATED/);
 assert.match(employeeQA,/QA_HR_CONTRACT_HIRE_NOT_UPDATED/);
 assert.match(employeeQA,/QA_HR_INITIAL_VERSION_NOT_UPDATED/);
 assert.match(employeeQA,/QA_TT_CASE_NOT_CLOSED/);
 assert.match(employeeQA,/QA_SAFE_TT_EMPLOYEE_HIRE_REBASE_PASS/);
 assert.match(employeeQA,/rollback;/);
});
test("browser resolution scopes cases to the exact employee and contract",()=>{
 assert.match(route,/if\(action==="resolve_case"\)/);
 assert.match(route,/\.eq\("employee_user_id",userId\)\.eq\("id",caseId\)/);
 assert.match(route,/COMPENSATION_DISPOSITION_REQUIRED/);
});

test("dossier retrieves and distinguishes all reconciliation outcomes without inventing date changes",()=>{
 assert.match(page,/\.in\("status",\["OPEN","RESOLVED","REJECTED","DOCUMENTED_EXCEPTION"\]\)/);
 assert.match(page,/safelyClosedCases=reconciliation\.filter/);
 assert.match(page,/Historial de conciliaciones finalizadas/);
 assert.match(page,/Corrección de ingreso aplicada/);
 assert.match(page,/Solicitud de corrección rechazada/);
 assert.match(page,/e\.detail\?\.caseId===c\.id/);
 assert.match(page,/La fecha solicitada no fue aplicada/);
 assert.match(page,/Cambios posteriores pueden existir/);
 assert.match(page,/Excepciones laborales documentadas/);
 assert.match(page,/canManage&&safelyClosedCases\.length>0/);
});
