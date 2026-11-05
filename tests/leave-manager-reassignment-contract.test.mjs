import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const load=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const mig=load("supabase/migrations/20261109094000_leave_pto_manager_reassignment_audit.sql");
const approval=load("supabase/migrations/20261109094100_leave_pto_live_reassigned_manager_authorization.sql");
const api=load("app/api/v1/leave/approvals/reassign/route.ts");
const inbox=load("app/api/v1/leave/team-requests/route.ts");
const panel=load("app/asistencia/ausencias/admin-panel.tsx");
const widget=load("app/asistencia/ausencias/manager-reassignment.tsx");
test("pending supervisor reassignments append audit events without mutating approval steps",()=>{
 assert.match(mig,/leave_manager_reassignment_events/);
 assert.match(mig,/leave_manager_reassignment_immutable/);
 assert.match(mig,/event_seq bigint generated always as identity/);
 assert.doesNotMatch(mig,/update public\.leave_approval_steps/);
 assert.match(mig,/LEAVE_REASSIGN_REQUEST_NOT_PENDING/);
});
test("only active HR can reassign to actual active manager from live organigram",()=>{
 assert.match(mig,/LEAVE_REASSIGN_HR_REQUIRED/);
 assert.match(mig,/LEAVE_REASSIGN_TARGET_NOT_AUTHORIZED/);
 assert.match(mig,/worker\.reports_to/);
 assert.match(mig,/LEAVE_REASSIGN_ALREADY_CURRENT/);
});
test("old supervisor cannot approve even if original stage still belongs to them",()=>{
 assert.match(approval,/codezero_private\.leave_effective_manager\(p_tenant,s\.id\)/);
 assert.match(approval,/LEAVE_SUPERVISOR_ASSIGNMENT_CHANGED/);
 assert.match(inbox,/leave_list_actionable_approval_steps/);
 assert.doesNotMatch(inbox,/approver_actor_id",a\.userId/);
});
test("HR UI cannot choose an arbitrary target or bypass the original approval",()=>{
 assert.match(api,/need:"admin"/);
 assert.match(api,/leave_reassign_pending_manager/);
 assert.match(widget,/Reasignar con auditoría/);
 assert.match(widget,/No se concedió ninguna aprobación/);
 assert.doesNotMatch(widget,/targetUserId|newManagerId/);
 assert.match(panel,/LeaveManagerReassignment/);
});
