import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync(new URL(
  "../app/api/hr-employees/[organizationId]/preview/route.ts",import.meta.url),"utf8");
const ui = readFileSync(new URL(
  "../app/teams/[organizationId]/hr/hr-workspace.tsx",import.meta.url),"utf8");

test("HR file preview returns only a bounded sample and count, not full uploaded PII",()=>{
  assert.match(source,/validCount: preview\.valid\.length/);
  assert.match(source,/sample: preview\.valid\.slice\(0, 10\)/);
  assert.match(source,/code: item\.code, fullName: item\.fullName/);
  assert.doesNotMatch(source,/valid: preview\.valid[,}]/);
  assert.match(source,/canImport: preview\.valid\.length > 0 && preview\.errors\.length === 0/);
  assert.match(source,/Cache-Control.*private, no-store/);
});
test("HR preview UI consumes the bounded shape and cannot truncate displayed counts",()=>{
  assert.match(ui,/type ImportPreview = \{ total: number; validCount: number; sample:/);
  assert.match(ui,/Válidos: \{preview\.validCount\}/);
  assert.match(ui,/preview\.sample\.map/);
  assert.doesNotMatch(ui,/preview\.valid\.length|preview\.valid\.slice/);
});
test("confirmed imports still validate complete uploaded file transactionally",()=>{
  const submit=readFileSync(new URL(
    "../app/api/hr-employees/[organizationId]/import/route.ts",import.meta.url),"utf8");
  assert.match(submit,/previewEmployeeCsv/);
  assert.match(submit,/previewEmployeeXlsx/);
  assert.match(submit,/hr_import_employees/);
  assert.match(submit,/incoming\.errors\.length/);
  assert.match(submit,/GARCILOGA_HR_EMPLOYEES/);
  assert.match(submit,/trustedWorkspaceMutation/);
});
