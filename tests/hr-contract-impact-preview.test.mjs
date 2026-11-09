import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=(path)=>readFileSync(path,"utf8");
const sql=read("supabase/migrations/20261109124000_hr_contract_correction_impact_preview.sql");
const api=read("app/api/hr/employee-contracts/impact/route.ts");
const ui=read("app/teams/[organizationId]/person/[userId]/contracts/contract-impact-preview.tsx");
const page=read("app/teams/[organizationId]/person/[userId]/contracts/page.tsx");
test("vista previa: lectura sin alterar contrato, fichajes ni ledger",()=>{
 assert.match(sql,/hr_correct_first_contract_start\(/);
 assert.match(sql,/p_new_start,'Vista previa del impacto contractual',true/);
 assert.match(sql,/leave_ledger_entries/);
 assert.match(sql,/tt_time_punches_raw/);
 assert.match(sql,/hr_employee_contract_documents/);
 assert.match(sql,/affectedDateRange/);
 assert.doesNotMatch(sql,/update public\./);
 assert.doesNotMatch(sql,/delete from public\./);
});
test("endpoint de impacto verifica administrador, tenant, contrato y límite de consultas",()=>{
 assert.match(api,/if\(!session\?\.manager\)/);
 assert.match(api,/consumeRateLimit\(/);
 assert.match(api,/\.eq\("organization_id",org\)\.eq\("id",contractId\)/);
 assert.match(api,/\.eq\("user_id",userId\)/);
 assert.match(api,/hr_preview_contract_correction_impact/);
 assert.match(api,/Cache-Control/);
});
test("el expediente requiere una vista previa actual antes de habilitar corrección",()=>{
 assert.match(page,/ContractImpactPreview/);
 assert.match(ui,/verified===newStart\+"\|"\+reason/);
 assert.match(ui,/disabled=\{!ready\}/);
 assert.match(ui,/name="action" value="correct_start"/);
 assert.match(ui,/fetch\(target\.toString\(\),\{credentials:"same-origin",cache:"no-store"\}\)/);
 assert.match(ui,/employeeSignedPeriods/);
 assert.match(ui,/supervisorApprovedPeriods/);
 assert.match(ui,/leaveLedgerEntries/);
});
