import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");

test("Time Tracking assigned policies are versioned, not rewritten in place",()=>{
 const code=read("app/asistencia/configuracion/actions.ts");
 assert.match(code,/tt_policy_assignments/);
 assert.match(code,/\.eq\("policy_id",id\)/);
 assert.match(code,/if\(\(count\?\?0\)>0\)\{/);
 assert.match(code,/\.insert\(row\)/);
 assert.match(code,/vigencia futura/);
});
test("Time Tracking policy editor preserves advanced rules from the prior revision",()=>{
 const code=read("lib/time-tracking/policy-form.ts");
 assert.match(code,/previous\?: AttendancePolicy/);
 assert.match(code,/structuredClone\(previous \?\? POLICY_PRESETS\[preset\]\)/);
 assert.match(code,/previous \? p\.rounding\.clockOut : rr/);
 assert.match(code,/other!==currentMeal && other!==currentRest/);
});
test("Time Off accrual API requires authorized HR and an immutable ledger RPC",()=>{
 const code=read("app/api/v1/leave/accrual/custom/route.ts");
 assert.match(code,/need:"admin"/);
 assert.match(code,/\.eq\("tenant_id",org\)/);
 assert.match(code,/leave_grant_bucket/);
 assert.match(code,/EXISTING_CYCLE_TERMS_DIFFER/);
 assert.match(code,/idempotency/);
 assert.doesNotMatch(code,/update\(\{\s*(?:balance|granted_units):/);
});
test("central settings exposes both company policy builders",()=>{
 const code=read("lib/settings-catalog.ts");
 assert.match(code,/Time Tracking/);
 assert.match(code,/políticas|Políticas/);
 assert.match(code,/\/time-off\/configuracion/);
});
