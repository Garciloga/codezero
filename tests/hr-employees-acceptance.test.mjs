import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {HR_CSV_TEMPLATE, HR_MAX_IMPORT_ROWS, HrError, previewEmployeeCsv} from "../lib/hr-employees/domain.ts";

const path = file => readFileSync(new URL("../"+file,import.meta.url),"utf8");
const row = n => "EMP"+n+",Empleado "+n+",emp"+n+"@example.com,Analista,Operaciones,Norte,2026-01-01";

test("exact maximum CSV batch is accepted, 2001st employee is rejected even without a final line break", () => {
 const csv = HR_CSV_TEMPLATE + Array.from({length: HR_MAX_IMPORT_ROWS}, (_,n) => row(n)).join("\r\n");
 const valid = previewEmployeeCsv(csv);
 assert.equal(valid.valid.length,2000);
 assert.equal(valid.errors.length,0);
 for(const suffix of ["", "\r\n"]){
  assert.throws(()=>previewEmployeeCsv(csv+"\r\n"+row(2000)+suffix),
    error=>error instanceof HrError && error.code==="HR_CSV_TOO_MANY_ROWS");
 }
});
test("HR SQL is staged outside executable migrations and preserves transactional ownership", () => {
 const base=path("docs/hr-employees/20261016_hr_records.DRAFT.sql");
 const workflows=path("docs/hr-employees/20261016_hr_workflows.DRAFT.sql");
 assert.match(base,/hr_can_administer/);
 assert.match(base,/enable row level security/g);
 assert.match(base,/hr_license_events/);
 for(const marker of ["hr_import_employees","hr_update_employee","hr_request_invitation_intents",
                       "HR_HISTORY_IMMUTABLE","HR_VERSION_CONFLICT"])
   assert.ok(workflows.includes(marker),marker);
 for(const source of [base,workflows]) {
   assert.match(source,/--.*not.*Supabase|not a Supabase migration|not applied|DRAFT|Draft/mi);
   assert.doesNotMatch(source,/stripe\.|auth\.admin|inviteUserByEmail|checkout\.sessions/i);
 }
});
test("all HR route entry points fail closed by sandbox, organization and membership", () => {
 const routes=[
  "app/api/hr-employees/[organizationId]/preview/route.ts",
  "app/api/hr-employees/[organizationId]/import/route.ts",
  "app/api/hr-employees/[organizationId]/employees/route.ts",
  "app/api/hr-employees/[organizationId]/employees/[employeeId]/route.ts",
  "app/api/hr-employees/[organizationId]/invitations/route.ts",
  "app/api/hr-employees/[organizationId]/reports/route.ts",
  "app/api/hr-employees/[organizationId]/export/route.ts",
  "app/api/hr-employees/[organizationId]/lifecycle/route.ts",
 ];
 for(const file of routes){
  const source=path(file);
  assert.match(source,/workspaceSandboxEnabled\(\)/,file);
  assert.match(source,/GARCILOGA_HR_EMPLOYEES/,file);
  assert.match(source,/companyContext\(organizationId\)/,file);
  assert.match(source,/!session\?\.manager/,file);
  assert.match(source,/organizationId/,file);
  assert.match(source,/private, no-store/,file);
 }
 for(const file of routes.filter(p=>!p.includes("/preview/"))){
   const source=path(file);
   assert.doesNotMatch(source,/stripe|inviteUserByEmail|auth\.admin\./i,file);
 }
 for(const file of routes.filter(p=>!p.endsWith("/employees/route.ts"))){
   const source=path(file);
   if(source.includes("export async function POST"))
     assert.match(source,/trustedWorkspaceMutation/,file);
 }
});
