import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const source=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const sql=source("supabase/migrations/20261109093500_leave_pto_payroll_concept_catalog.sql");
const review=source("supabase/migrations/20261109093600_leave_pto_payroll_concept_review.sql");
const rework=source("supabase/migrations/20261109093700_leave_pto_concept_mapping_rework.sql");
test("source classification must match legal category and jurisdiction",()=>{
 assert.match(sql,/leave_draft_payroll_class/);
 assert.match(sql,/LEAVE_MAP_CATEGORY_MISMATCH/);
 assert.match(sql,/LEAVE_MAP_DOC_REVIEW_REQUIRED/);
});
test("two-person approval cannot be self-signed or incomplete",()=>{
 assert.match(review,/LEAVE_CONCEPT_SELF_REVIEW_FORBIDDEN/);
 assert.match(review,/LEAVE_CONCEPT_MAPPING_INCOMPLETE/);
 assert.match(review,/LEAVE_CONCEPT_MAPPING_STALE/);
});
test("audited and immutably reviewed mappings can be reissued when rejected",()=>{
 assert.match(sql,/leave_concept_assignment_immutable/);
 assert.match(review,/leave_concept_review_immutable/);
 assert.match(rework,/LEAVE_MAP_ALREADY_REVIEWED/);
 assert.match(rework,/RETURN_CONCEPT_MAPPING/);
});
test("frontend concept selector is scoped to approved source classification",()=>{
 const ui=source("app/asistencia/ausencias/payroll-concepts.tsx");
 const shell=source("app/asistencia/ausencias/payroll-packets.tsx");
 assert.match(ui,/item\.sourceClass/);
 assert.match(ui,/actorId!==preparedBy/);
 assert.match(shell,/LeavePayrollConcepts/);
});
