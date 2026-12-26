import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const read=(relative)=>readFileSync(new URL("../"+relative,import.meta.url),"utf8");
const migration=read("supabase/migrations/20261109091300_leave_pto_approval_chain.sql");
const fix=read("supabase/migrations/20261109091400_leave_pto_rejection_stage_fix.sql");
const cancel=read("supabase/migrations/20261109091500_leave_pto_controlled_cancellation.sql");
const manager=read("supabase/migrations/20261109091600_leave_pto_live_manager_authorization.sql");
const coverage=read("supabase/migrations/20261109091700_leave_pto_department_coverage_escalation.sql");
const api=read("app/api/v1/leave/requests/[id]/decision/route.ts");
const cancelApi=read("app/api/v1/leave/requests/[id]/cancel/route.ts");
const inbox=read("app/api/v1/leave/team-requests/route.ts");

test("approval chain captures employee supervisor from existing organization memberships",()=>{
 assert.match(migration,/member\.reports_to/);
 assert.match(migration,/boss\.active and boss\.role in \('manager','supervisor','admin','owner'\)/);
 assert.match(migration,/HR_ADMIN_IF_LONG_LEAVE/);
 assert.match(migration,/approver_role='DIRECT_MANAGER'/);
});
test("only scoped manager or HR can approve and no self approval",()=>{
 assert.match(migration,/LEAVE_SELF_APPROVAL_FORBIDDEN/);
 assert.match(migration,/LEAVE_APPROVER_NOT_ASSIGNED/);
 assert.match(migration,/LEAVE_HR_APPROVAL_REQUIRED/);
 assert.match(api,/need:"manager"/);
 assert.match(api,/leave_advance_approval/);
 assert.doesNotMatch(api,/rpc\("leave_decide_request"/);
 assert.match(inbox,/leave_list_actionable_approval_steps/);
});
test("ledger is finalized only on last approval and every action is immutable",()=>{
 assert.match(migration,/if next_step is null then[\s\S]*?leave_decide_request/);
 assert.match(migration,/leave_approval_actions_immutable/);
 assert.match(migration,/LEAVE_APPROVAL_IDEMPOTENCY_REUSED/);
 assert.match(migration,/revoke execute on function public\.leave_decide_request[\s\S]*?from service_role/);
});
test("rejected stages and future cancellation are handled separately",()=>{
 assert.match(fix,/new\.status='REJECTED'[\s\S]*?status='WAITING'/);
 assert.match(cancel,/LEAVE_IN_PROGRESS_NEEDS_PAYROLL_RECONCILIATION/);
 assert.match(cancel,/leave_cancellation_immutable/);
 assert.match(cancelApi,/leave_cancel_request/);
 assert.match(cancelApi,/need:"member"/);
});

test("current reporting line is rechecked and manager transfer revokes previous authority",()=>{
 assert.match(manager,/worker\.reports_to=p_actor/);
 assert.match(manager,/LEAVE_SUPERVISOR_ASSIGNMENT_CHANGED/);
});
test("department coverage risk escalates to HR without silently auto-rejecting PTO",()=>{
 assert.match(coverage,/max_concurrent_absent_pct_in_dept/);
 assert.match(coverage,/new\.team_concurrency_warning_triggered/);
 assert.match(coverage,/or new\.team_concurrency_warning_triggered/);
 assert.doesNotMatch(coverage,/raise exception 'LEAVE_COVERAGE_BLOCKED'/);
});
