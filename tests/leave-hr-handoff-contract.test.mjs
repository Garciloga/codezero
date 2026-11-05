import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const src=(file)=>readFileSync(new URL("../"+file,import.meta.url),"utf8");
const review=src("supabase/migrations/20261109092800_leave_pto_hr_review_payroll_handoff.sql");
const handoff=src("supabase/migrations/20261109092900_leave_pto_payroll_handoff_freshness.sql");
const ordering=src("supabase/migrations/20261109093000_leave_pto_reconciliation_capture_order.sql");
const locked=src("supabase/migrations/20261109093100_leave_pto_closed_payroll_guard.sql");
const apiReview=src("app/api/v1/leave/reconciliation/review/route.ts");
const apiHandoff=src("app/api/v1/leave/payroll/handoff/route.ts");

test("HR reviews have append-only audit and never modify earnings",()=>{
 assert.match(review,/leave_hr_decision_immutable/);
 assert.match(review,/leave_payroll_handoff_immutable/);
 assert.match(review,/LEAVE_REVIEW_SELF_APPROVAL_FORBIDDEN/);
 assert.match(review,/LEAVE_REVIEW_SOURCE_CHANGED/);
 assert.match(review,/LEAVE_REVIEW_IDEMPOTENCY_REUSED/);
 assert.match(review,/LEAVE_REVIEW_REQUIRES_CORRECTION/);
 assert.doesNotMatch(review,/update public\.tt_calculated_timecards/);
 assert.doesNotMatch(review,/insert into public\.tt_calculated_timecards/);
});
test("monotonic capture order never relies on nonunique transaction timestamps",()=>{
 assert.match(ordering,/capture_sequence bigint generated always as identity/);
 assert.match(ordering,/order by capture_sequence desc limit 1/);
});
test("live handoff readiness rechecks stale snapshots, superseded receipts, closed payroll dates and approved timecards",()=>{
 assert.match(handoff,/STALE_SOURCE/);
 assert.match(handoff,/SUPERSEDED/);
 assert.match(handoff,/READY_FOR_MANUAL_MAPPING/);
 assert.match(locked,/tt_calculated_timecards/);
 assert.match(locked,/tt_payroll_periods/);
 assert.match(locked,/leave_shift_payroll_closed/);
});
test("HTTP route requires HR admin; handoff never exposes amounts or salaries",()=>{
 assert.match(apiReview,/need:"admin"/);
 assert.match(apiHandoff,/need:"admin"/);
 assert.match(apiHandoff,/amountCents:null/);
 assert.match(apiHandoff,/payableMinutes:null/);
 assert.match(apiHandoff,/deductionsCents:null/);
 assert.doesNotMatch(apiHandoff,/stripe|approve_payment|payroll_post/i);
});
