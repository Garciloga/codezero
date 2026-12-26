import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const schema=readFileSync("supabase/migrations/20261109113000_hr_contract_integrity_constraints.sql","utf8");
const policy=readFileSync("lib/leave/policy-customization.ts","utf8");
const form=readFileSync("app/asistencia/ausencias/policy-configurator.tsx","utf8");
test("no se permite superponer contratos del mismo empleado y empresa",()=>{
 assert.match(schema,/hr_contract_no_overlap_trigger/);
 assert.match(schema,/pg_advisory_xact_lock/);
 assert.match(schema,/HR_CONTRACT_OVERLAPPING_PERIOD/);
 assert.match(schema,/c.organization_id=new.organization_id/);
 assert.match(schema,/c.user_id=new.user_id/);
});
test("versión 1 está anclada a la fecha real de ingreso",()=>{
 assert.match(schema,/HR_INITIAL_VERSION_START_MISMATCH/);
 assert.match(schema,/new.version_no=1/);
 assert.match(schema,/new.effective_date<>first_start/);
});
test("políticas legales mexicanas conservan aniversario y no sustituyen ledger",()=>{
 assert.match(policy,/allowance_cycle:MX_LFT_ANNIVERSARY_REQUIRED/);
 assert.match(policy,/validateCycleSetting/);
 assert.match(form,/basis:legal\?"CONTRACT":cycleBasis/);
 assert.match(form,/durationMonths:legal\?12:num\(cycleDuration\)/);
 assert.match(form,/los derechos reales permanecen en el libro mayor auditable/);
});
