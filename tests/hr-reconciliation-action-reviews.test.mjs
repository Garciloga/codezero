import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=path=>readFileSync(path,"utf8");
const sql=read("supabase/migrations/20261109131000_hr_reconciliation_action_reviews.sql");
const fk=read("supabase/migrations/20261109132000_hr_reconciliation_review_scope_fk.sql");
const page=read("app/teams/[organizationId]/person/[userId]/contracts/page.tsx");
const integrity=read("supabase/migrations/20261109133000_hr_review_integrity_on_insert.sql");
const route=read("app/api/hr/employee-contracts/route.ts");

test("cada hallazgo permite decisiones auditadas sin sobrescribir historiales",()=>{
 assert.match(sql,/create table public\.hr_contract_reconciliation_action_reviews/);
 assert.match(sql,/decision in \('VERIFIED','ADJUSTMENT_REQUIRED','NOT_APPLICABLE'\)/);
 assert.match(sql,/hr_action_review_immutable/);
 assert.match(sql,/hr_action_review_no_truncate/);
 assert.match(sql,/HR_RECON_REVIEW_IMMUTABLE/);
 assert.match(sql,/RECONCILIATION_ACTION_REVIEWED/);
 assert.doesNotMatch(sql,/update public\.leave_ledger_entries/);
 assert.doesNotMatch(sql,/delete from public\.tt_time_punches_raw/);
});
test("nadie puede incluir decisiones ajenas al diagnóstico o a otra organización",()=>{
 assert.match(sql,/v_latest_evidence<>p_evidence/);
 assert.match(sql,/HR_RECON_ACTION_NOT_IN_SNAPSHOT/);
 assert.match(sql,/v_evidence\.contract_id<>v_case\.contract_id/);
 assert.match(sql,/role not in/);
 assert.match(sql,/grant execute on function public\.hr_review_contract_reconciliation_action/);
 assert.match(fk,/foreign key\(organization_id,case_id,evidence_id\)/);
});
test("el backend usa rol empresarial y valida referencias antes de enviar la revisión",()=>{
 assert.match(route,/if\(action==="review_action"\)/);
 assert.match(route,/hr_review_contract_reconciliation_action/);
 assert.match(route,/p_actor:session\.user\.id/);
 assert.match(route,/\.eq\("organization_id",org\)\.eq\("contract_id",contractId\)/);
 assert.match(route,/isTrustedBrowserRequest/);
});
test("el expediente muestra la última revisión del hallazgo sin exponerlo a otros empleados",()=>{
 assert.match(page,/canManage&&reconciliation\.length/);
 assert.match(page,/hr_contract_reconciliation_action_reviews/);
 assert.match(page,/r\.evidence_id===e\.id&&r\.action_code===a\.code/);
 assert.match(page,/name="action" value="review_action"/);
 assert.match(page,/name="decision"/);
 assert.match(page,/name="review_note"/);
});

test("DB also rejects a forged direct review and stale evidence",()=>{
 assert.match(integrity,/hr_action_review_validate_insert/);
 assert.match(integrity,/HR_RECON_REVIEW_CONTRACT_CHANGED/);
 assert.match(integrity,/HR_RECON_REVIEW_EVIDENCE_STALE/);
 assert.match(integrity,/HR_RECON_REVIEW_NOTE_HASH_MISMATCH/);
 assert.match(integrity,/v_role not in \('owner','admin'\)/);
 assert.match(integrity,/v_evidence.contract_id<>v_case.contract_id/);
});
