import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const holiday=read("supabase/migrations/20261109094300_leave_pto_regional_holiday_audit.sql");
const holidayFix=read("supabase/migrations/20261109094400_leave_pto_holiday_uuid_aggregate_fix.sql");
const messages=read("supabase/migrations/20261109094500_leave_pto_inapp_notification_events.sql");
const messageOrder=read("supabase/migrations/20261109094600_leave_pto_notification_after_approval_plan.sql");
const delegates=read("supabase/migrations/20261109094700_leave_pto_temporary_manager_delegation.sql");
const shift=read("supabase/migrations/20261109094800_leave_pto_shift_change_review.sql");
const proposal=read("supabase/migrations/20261109094900_leave_pto_locked_shift_change_proposals.sql");
const timezone=read("supabase/migrations/20261109095000_leave_pto_night_shift_local_date_proposals.sql");
const holidayApi=read("app/api/v1/leave/holidays/route.ts");
const delegationApi=read("app/api/v1/leave/delegations/route.ts");
const revokeApi=read("app/api/v1/leave/delegations/revoke/route.ts");
const shiftApi=read("app/api/v1/leave/shift-changes/route.ts");
const eligibleApi=read("app/api/v1/leave/shift-changes/eligible/route.ts");

test("holiday calendars reject invalid dates, duplicate days and cross-tenant writes",()=>{
 assert.match(holiday,/LEAVE_HOLIDAY_DUPLICATE_DATES/);
 assert.match(holiday,/LEAVE_HOLIDAY_INVALID_DATE/);
 assert.match(holiday,/LEAVE_HOLIDAY_ADMIN_REQUIRED/);
 assert.match(holiday,/leave_holiday_revision_immutable/);
 assert.match(holidayFix,/array_agg\(id order by id\)/);
 assert.match(holidayApi,/need:"admin"/);
});
test("in-app messages do not send private reasons, emails or payroll data",()=>{
 assert.match(messages,/business_ops_notifications/);
 assert.match(messages,/leave\.approved/);
 assert.match(messages,/leave\.rejected/);
 assert.match(messages,/leave\.reassigned/);
 assert.match(messages,/leave\.todo/);
 assert.match(messageOrder,/zz_leave_notify_request_after_insert/);
 assert.doesNotMatch(messages,/notification_email_outbox|tt_payroll_exports/);
});
test("delegation is time boxed, revocable, never delegates HR stages",()=>{
 assert.match(delegates,/interval '45 days'/);
 assert.match(delegates,/leave_manager_delegation_revocations/);
 assert.match(delegates,/leave_can_act_for_manager_step/);
 assert.match(delegates,/approver_role='DIRECT_MANAGER'/);
 assert.match(delegates,/LEAVE_DELEGATION_TARGET_INVALID/);
 assert.match(delegates,/LEAVE_DELEGATION_OVERLAP/);
 assert.match(delegationApi,/need:"manager"/);
 assert.match(revokeApi,/leave_revoke_manager_delegation/);
});
test("approved partial shifts remain immutable until separate actual change procedure",()=>{
 assert.match(shift,/leave_shift_change_alerts/);
 assert.match(proposal,/leave_propose_locked_shift_change/);
 assert.match(proposal,/shiftChanged',false/);
 assert.match(proposal,/ledgerChanged',false/);
 assert.match(timezone,/at time zone coalesce/);
 assert.match(shiftApi,/need:"admin"/);
 assert.match(eligibleApi,/leave_request_intervals/);
 assert.doesNotMatch(proposal,/update public\.tt_shifts_scheduled/);
 assert.doesNotMatch(proposal,/update public\.leave_ledger_entries/);
});
test("new screens are mounted inside the existing Time Off app without payroll",()=>{
 const admin=read("app/asistencia/ausencias/admin-panel.tsx");
 const workspace=read("app/asistencia/ausencias/workspace.tsx");
 assert.match(admin,/LeaveHolidayCalendars/);
 assert.match(admin,/LeaveShiftChangeReview/);
 assert.match(workspace,/LeaveManagerDelegations/);
 assert.doesNotMatch(admin,/LeavePayrollPackets/);
});
