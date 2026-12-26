import test from "node:test";
import assert from "node:assert/strict";
import {existsSync,readFileSync,readdirSync} from "node:fs";
import {fileURLToPath} from "node:url";
import path from "node:path";
const root=fileURLToPath(new URL("../",import.meta.url));
const at=(p)=>path.join(root,p);
const migrationDir=at("supabase/migrations");
const src=readFileSync(at("supabase/migrations/20261109092800_leave_pto_hr_review_only.sql"),"utf8");
test("Time Off release candidate has no payroll-specific API or component",()=>{
 assert.equal(existsSync(at("app/api/v1/leave/payroll")),false);
 for(const n of ["payroll-concepts.tsx","payroll-packets.tsx","payroll-transfer.tsx"])
  assert.equal(existsSync(at("app/asistencia/ausencias/"+n)),false);
});
test("payroll migration series 928–939 was replaced with HR-only evidence review",()=>{
 const names=readdirSync(migrationDir);
 for(let num=29;num<=39;num++){
  assert.equal(names.some(x=>x.startsWith("2026110909"+String(num).padStart(2,"0")+"00_leave_pto")),false,String(num));
 }
 assert.equal(names.includes("20261109092800_leave_pto_hr_review_payroll_handoff.sql"),false);
 assert.match(src,/leave_reconciliation_hr_decisions/);
 assert.match(src,/leave_review_reconciliation/);
 assert.doesNotMatch(src,/leave_payroll_|tt_payroll_periods|handoffDraftId/);
});
test("HR panel only communicates evidence validation, not payroll handoff",()=>{
 const admin=readFileSync(at("app/asistencia/ausencias/admin-panel.tsx"),"utf8");
 assert.doesNotMatch(admin,/handoffDraftId|LeavePayrollPackets|mapeo manual en nómina/);
 assert.match(admin,/Conciliación devuelta para corrección/);
});
