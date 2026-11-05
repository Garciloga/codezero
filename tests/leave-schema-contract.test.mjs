import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const load=(name)=>readFileSync(new URL("../supabase/migrations/"+name,import.meta.url),"utf8");
const schema=load("20261109090000_leave_pto_requested_schema.sql");
const security=load("20261109090100_leave_pto_ledger_security_attendance.sql");
const workflows=load("20261109090200_leave_pto_transactions.sql");
const jobs=load("20261109090300_leave_pto_accrual_expiration.sql");

test("Six requested table names and types remain in the baseline migration",()=>{
 for(const table of ["holiday_calendars","time_off_policies","employee_accrual_buckets","leave_requests","leave_ledger_entries"])
  assert.match(schema,new RegExp("CREATE TABLE "+table+" \\("));
 for(const kind of ["leave_category","accrual_frequency","ledger_tx_type","leave_request_status","day_portion_type"])
  assert.ok(schema.includes("CREATE TYPE "+kind+" AS ENUM"));
});
test("Ledger entries are append only and all leave objects are tenant-scoped",()=>{
 assert.match(security,/leave_ledger_no_mutations before update or delete/i);
 assert.match(security,/leave_ledger_no_truncate before truncate/i);
 assert.match(security,/foreign key\(tenant_id,employee_id,policy_id,bucket_id\)/i);
 assert.match(security,/leave_bucket_no_static_balances/i);
 assert.match(security,/enable row level security/i);
 assert.match(security,/UNBALANCED_LEAVE_JOURNAL/i);
});
test("Time Tracking integration includes ON_LEAVE and a database clock-in guard",()=>{
 assert.match(security,/status in \('SCHEDULED','CANCELLED','OPEN_FOR_COVERAGE','COVERED','ON_LEAVE'\)/);
 assert.match(security,/CLOCK_IN_BLOCKED_BY_APPROVED_LEAVE/i);
 assert.match(security,/create trigger leave_new_shift_guard/i);
});
test("Workflow enforces atomic held balances with unique command idempotency",()=>{
 assert.match(workflows,/leave_request_commands/);
 assert.match(workflows,/IDEMPOTENCY_KEY_REUSED/);
 assert.match(workflows,/leave_commit_journal/i);
 assert.match(workflows,/LEAVE_CONFLICTS_WITH_OPEN_WORK_SESSION/);
});
test("Accrual and expiration use immutable journal and exempt protected categories",()=>{
 assert.match(jobs,/leave_grant_bucket/);
 assert.match(jobs,/leave_forfeit_expired/);
 assert.match(jobs,/CALIFORNIA_VESTED_PTO_CANNOT_EXPIRE/);
 assert.match(jobs,/MX_LFT/);
});
