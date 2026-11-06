import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const read=(path)=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const scope=read("lib/time-tracking/employee-attendance-access.ts");
const status=read("app/api/v1/employees/[id]/shift-status/route.ts");
const punches=read("app/api/v1/punches/route.ts");
const evidence=read("app/api/v1/leave/reconciliation/route.ts");
const eligible=read("app/api/v1/leave/shift-changes/eligible/route.ts");
const candidates=read("app/api/v1/leave/reconciliation/shifts/route.ts");

test("attendance employee authorization is tenant-scoped, active and report-aware",()=>{
  assert.match(scope,/targetEmployeeId === actor\.employeeId/);
  assert.match(scope,/if \(!actor\.isManager\) return false/);
  assert.match(scope,/\.eq\("organization_id", actor\.org\)/);
  assert.match(scope,/\.eq\("id", targetEmployeeId\)/);
  assert.match(scope,/if \(!employee\.active \|\| !employee\.user_id\) return false/);
  assert.match(scope,/if \(actor\.isAdmin\) return true/);
  assert.match(scope,/\.eq\("reports_to", actor\.userId\)/);
  assert.match(scope,/return !membershipError && !!membership/);
});

test("status, kiosk and leave attendance evidence use the same fail-closed actor scope",()=>{
  for(const [name,code] of [["shift-status",status],["kiosk",punches],["leave-evidence",evidence]]){
    assert.match(code,/canAccessEmployeeAttendance\(/,name);
  }
  assert.match(status,/\.eq\("organization_id", a\.org\)\.eq\("employee_id", employeeId\)/);
  assert.match(punches,/\.update\(\{ \.\.\.proj, requires_review: anyFlag \|\| undefined \}\)\.eq\("organization_id", a\.org\)\.eq\("employee_id", employeeId\)/);
  assert.match(punches,/\.eq\("organization_id", a\.org\)\.eq\("employee_id", employeeId\)\.in\("client_punch_id"/);
});

test("leave shift candidates join request, interval and scheduled shift by employee",()=>{
  assert.match(eligible,/approvedOwners\.get\(x\.request_id\)===x\.employee_id/);
  assert.match(eligible,/shift\.employee_id\s*!==\s*i\.employee_id/);
  assert.match(candidates,/approvedOwners\.get\(i\.request_id\)===i\.employee_id/);
  assert.match(candidates,/ownersByShift\.get\(s\.id\)\?\.has\(s\.employee_id\)/);
});
