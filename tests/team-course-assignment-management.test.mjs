import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const read=(path)=>readFileSync(path,"utf8");
const route=read("app/api/teams/course-assign/route.ts");
const sql=read("supabase/sandbox/migrations/20261013010000_team_course_assignment_management.sql");
const component=read("app/components/enterprise/draft-course-assignment-ledger.tsx");
const page=read("app/teams/[organizationId]/[section]/page.tsx");

test("team assignment management stays in isolated sandbox, not public or production",()=>{
 assert.match(route,/workspaceSandboxEnabled\(\)/);
 assert.match(route,/draftCourseAssignmentsEnabled\(\)/);
 assert.match(route,/trustedWorkspaceMutation/);
 assert.match(route,/workspaceUser\(\)/);
 assert.match(route,/consumeRateLimit/);
 assert.doesNotMatch(route,/\bassign_workspace_activity\b/);
 assert.doesNotMatch(sql,/\b(insert into|update|delete from)\s+public\.learning_assignments\b/i);
 assert.doesNotMatch(sql,/\b(insert into|update|delete from)\s+public\.lesson_progress\b/i);
});

test("bulk planning cannot confer access merely through team visibility",()=>{
 assert.match(sql,/g\.can_assign_courses=true/);
 assert.doesNotMatch(sql,/g\.can_view/);
 assert.match(sql,/m\.reports_to=p_actor/);
 assert.match(sql,/actor_role in \('owner','admin'\)/);
 assert.match(sql,/a\.organization_id=p_org/);
});

test("sensitive RPCs and audit log deny direct authenticated and anonymous access",()=>{
 for(const rpc of ["list_draft_course_assignments","revoke_draft_course_assignment"]){
  assert.match(sql,new RegExp("revoke all on function public\\."+rpc));
  assert.match(sql,new RegExp("grant execute on function public\\."+rpc));
 }
 assert.match(sql,/alter table public\.organization_course_assignment_events_drafts enable row level security/);
 assert.match(sql,/revoke all on public\.organization_course_assignment_events_drafts from public,anon,authenticated/);
 assert.match(sql,/audit_draft_course_assignment_trigger/);
});

test("team assignment ledger has server-paginated, editable and exportable results",()=>{
 assert.match(page,/p_offset:\(assignmentPage-1\)\*100/);
 assert.match(page,/showDraftLedger/);
 assert.match(page,/DraftCourseAssignmentLedger/);
 assert.match(route,/action==="revoke"/);
 assert.match(route,/export.*csv/);
 assert.match(route,/Content-Disposition/);
 assert.match(route,/text\.replaceAll\('"','""'\)/);
 assert.match(route,/\\s\*\[=\+\\-@\]/);
 assert.match(component,/assignment_id/);
 assert.match(component,/Cancelar plan/);
 assert.match(component,/Siguiente página/);
 assert.match(component,/fases/); 
});
