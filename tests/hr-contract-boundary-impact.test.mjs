import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const read=p=>readFileSync(p,"utf8");
const sql=read("supabase/migrations/20261109135000_hr_contract_boundary_detailed_preview.sql");
const fix=read("supabase/migrations/20261109140000_hr_first_contract_employee_id_ambiguity_fix.sql");
const identity=read("supabase/migrations/20261109141000_hr_contract_employee_identity_guard.sql");
const route=read("app/api/hr/employee-contracts/boundary/route.ts");
const component=read("app/teams/[organizationId]/person/[userId]/contracts/contract-boundary-impact.tsx");
const page=read("app/teams/[organizationId]/person/[userId]/contracts/page.tsx");

test("boundary preview requires administrator and leaves both ledgers untouched",()=>{
 assert.match(sql,/hr_preview_contract_correction_impact/);
 assert.match(sql,/v_role not in \('owner','admin'\)/);
 assert.match(sql,/revoke all on function public\.hr_preview_contract_boundary_impact/);
 assert.match(sql,/automaticPostingAllowed',false/);
 assert.match(sql,/proposedCompensationUnits',null/);
 assert.doesNotMatch(sql,/update public\.leave_ledger_entries/);
 assert.doesNotMatch(sql,/delete from public\.tt_time_punches_raw/);
});
test("groups ledger by bucket and type with exact untruncated totals",()=>{
 assert.match(sql,/group by l\.policy_id,l\.bucket_id,l\.transaction_type/);
 assert.match(sql,/sum\(l\.units_delta\) net_units/);
 assert.match(sql,/sum\(abs\(l\.units_delta\)\)/);
 assert.match(sql,/v_ledger_group_count>100/);
 assert.match(sql,/v_ledger_count/);
 assert.match(sql,/v_day_count>90/);
});
test("correction function resolves previous employee_id SQL ambiguity",()=>{
 assert.match(fix,/v_employee_id uuid/);
 assert.match(fix,/b\.employee_id=v_employee_id/);
 assert.match(fix,/where tenant_id=p_org and employee_id=v_employee_id/);
 assert.doesNotMatch(fix,/employee_id=employee_id/);
});
test("attendance employee linkage requires exact user identity in company",()=>{
 assert.match(identity,/e\.organization_id=new\.organization_id/);
 assert.match(identity,/e\.id=new\.tt_employee_id and e\.user_id=new\.user_id/);
 assert.match(identity,/HR_CONTRACT_ATTENDANCE_EMPLOYEE_MISMATCH/);
});
test("boundary report private API scopes case to employee, contract and tenant",()=>{
 assert.match(route,/if\(!session\?\.manager\)/);
 assert.match(route,/consumeRateLimit/);
 assert.match(route,/\.eq\("employee_user_id",employeeUserId\)/);
 assert.match(route,/\.eq\("contract_id",contractId\)/);
 assert.match(route,/\.eq\("status","OPEN"\)/);
 assert.match(route,/hr_preview_contract_boundary_impact/);
 assert.match(route,/no-store/);
});
test("mobile-friendly report renders only on request and never applies adjustments",()=>{
 assert.match(page,/ContractBoundaryImpact/);
 assert.match(component,/Consultar movimientos en el tramo afectado/);
 assert.match(component,/ledger\?\.groups/);
 assert.match(component,/attendance\?\.days/);
 assert.match(component,/Solo diagnóstico/);
 assert.match(component,/name="action" value="propose_adjustment"/);
 assert.match(component,/Guardar propuesta, sin contabilizar/);
 assert.doesNotMatch(component,/hr_post_compensation/);
});
