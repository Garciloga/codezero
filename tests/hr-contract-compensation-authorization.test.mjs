import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=(p)=>readFileSync(p,"utf8");
const sql=read("supabase/migrations/20261109145000_hr_compensation_independent_authorization.sql");
const route=read("app/api/hr/employee-contracts/route.ts");
const page=read("app/teams/[organizationId]/person/[userId]/contracts/page.tsx");

test("owner authorization is append-only, tenant scoped, and distinct from proposer",()=>{
 assert.match(sql,/create table public\.hr_contract_compensation_authorizations/);
 assert.match(sql,/unique\(organization_id,proposal_id\)/);
 assert.match(sql,/HR_COMP_AUTH_IMMUTABLE/);
 assert.match(sql,/hr_comp_authorization_no_truncate/);
 assert.match(sql,/v_role<>'owner'/);
 assert.match(sql,/new\.decided_by=v_proposal\.proposed_by/);
 assert.match(sql,/new\.decided_by=v_case\.requested_by/);
 assert.match(sql,/HR_COMP_AUTH_INDEPENDENCE_REQUIRED/);
 assert.match(sql,/HR_COMP_AUTH_DIGEST_INVALID/);
 assert.match(sql,/HR_COMP_AUTH_EVIDENCE_STALE/);
 assert.match(sql,/v_review\.decision<>'ADJUSTMENT_REQUIRED'/);
});
test("authorization does not create ledgers, minutes, or payroll postings",()=>{
 assert.match(sql,/posted',false/);
 assert.match(sql,/AUTHORIZED_FOR_SEPARATE_POSTING/);
 assert.doesNotMatch(sql,/insert into public\.leave_ledger_entries/);
 assert.doesNotMatch(sql,/insert into public\.leave_journal_postings/);
 assert.doesNotMatch(sql,/insert into public\.tt_retroactive_adjustments/);
 assert.doesNotMatch(sql,/insert into public\.payroll/);
});
test("form requires explicitly authenticated company owner and fully scoped proposal",()=>{
 assert.match(route,/if\(action==="authorize_compensation"\)/);
 assert.match(route,/session\.membership\.role!=="owner"/);
 assert.match(route,/hr_authorize_contract_compensation/);
 assert.match(route,/\.eq\("employee_user_id",userId\)\.eq\("id",caseId\)/);
 assert.match(route,/\.eq\("organization_id",org\)\.eq\("case_id",caseId\)/);
 assert.match(route,/explicit!=="on"/);
 assert.match(route,/isTrustedBrowserRequest/);
});
test("proposal approval is visible only to a separate owner, and previous decision is read-only",()=>{
 assert.match(page,/hr_contract_compensation_authorizations/);
 assert.match(page,/canAuthorize=context\.membership\.role==="owner"/);
 assert.match(page,/context\.user\.id!==p\.proposed_by&&context\.user\.id!==c\.requested_by/);
 assert.match(page,/name="action" value="authorize_compensation"/);
 assert.match(page,/name="confirm_no_posting"/);
 assert.match(page,/authorizationRows\.some\(a=>a\.proposal_id===p\.id\)/);
 assert.match(page,/no se han aplicado saldos|no contabilizan automáticamente/);
});
