import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const sql=readFileSync("supabase/migrations/20261109112000_hr_first_contract_date_correction.sql","utf8");
const route=readFileSync("app/api/hr/employee-contracts/route.ts","utf8");
const ui=readFileSync("app/teams/[organizationId]/person/[userId]/contracts/page.tsx","utf8");
test("corrección de fecha: dueños/admin con motivo obligatorio",()=>{
 assert.match(sql,/acting_role not in \('owner','admin'\)/);
 assert.match(sql,/length\(btrim\(coalesce\(p_reason,''\)\)\)<10/);
 assert.match(route,/isTrustedBrowserRequest/);
 assert.match(route,/p_dry_run:action==="preview_start"/);
});
test("bloquea modificaciones retroactivas con evidencia o documentos",()=>{
 for(const name of ["has_ledger","has_leave_requests","has_work_sessions","has_timecards",
  "has_punches","has_shifts","has_documents","has_timeline_conflicts","has_hire_mismatch"])
 assert.match(sql,new RegExp(name));
 assert.match(sql,/review_required.*?has_ledger or has_leave_requests/s);
 assert.match(sql,/if review_required then/);
 assert.match(sql,/return jsonb_build_object\('status','REVIEW_REQUIRED'/);
});
test("una corrección válida actualiza contrato, políticas y se audita",()=>{
 assert.match(sql,/update public.hr_employee_contracts set started_on=p_new_start/);
 assert.match(sql,/update public.hr_employee_contract_versions set effective_date=p_new_start/);
 assert.match(sql,/update public.tt_employees set hired_on=p_new_start/);
 assert.match(sql,/update public.employee_time_off_policy_assignments/);
 assert.match(sql,/update public.tt_policy_assignments/);
 assert.match(sql,/insert into public.hr_employee_contract_activity/);
});
test("expediente incluye previsualización y conciliación",()=>{
 const client=readFileSync("app/teams/[organizationId]/person/[userId]/contracts/contract-impact-preview.tsx","utf8");
 assert.match(ui,/ContractImpactPreview/);
 assert.match(client,/Revisar impacto/);
 assert.match(client,/Solicitar \/ aplicar corrección segura/);
 assert.match(ui,/review_required:/);
});
