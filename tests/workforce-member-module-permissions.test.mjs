import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");

test("leave balance changes and policies remain strictly admin-only",()=>{
 for(const path of [
  "app/api/v1/leave/grants/route.ts",
  "app/api/v1/leave/policies/route.ts",
  "app/api/v1/leave/assignments/route.ts",
  "app/api/v1/leave/accrual/custom/route.ts"
 ]){
  assert.match(read(path),/need:"admin"/,path);
 }
 const approval=read("app/api/v1/leave/requests/[id]/decision/route.ts");
 assert.match(approval,/SELF_APPROVAL_FORBIDDEN/);
 assert.match(approval,/need:"manager"/);
});

test("permission editor and API verify tenant admins and never assign admin rights",()=>{
 const api=read("app/api/company/module-permissions/route.ts");
 assert.match(api,/companyContext\(body.organizationId\)/);
 assert.match(api,/if\(!ctx\?\.manager\)/);
 assert.match(api,/set_company_module_permission/);
 assert.match(api,/isTrustedBrowserRequest/);
 const permission=read("lib/workforce-permissions-server.ts");
 assert.match(permission,/role==="owner"\|\|role==="admin"/);
 assert.match(permission,/canView:data\?\.can_view!==false/);
 assert.match(permission,/canEdit:data\?\.can_edit!==false/);
 const sql=read("supabase/migrations/20261109230214_company_employee_module_permissions.sql");
 assert.match(sql,/PROTECTED_ADMIN_ROLE/);
 assert.match(sql,/v_actor_role not in \('owner','admin'\)/);
 assert.match(sql,/create table public.organization_member_permission_audit/);
 assert.match(sql,/alter table public.organization_member_module_permissions enable row level security/);
 assert.match(sql,/revoke all on public.organization_member_module_permissions/);
});

test("all Time Off REST routes go through the central authorization function",()=>{
 const names=[
  "accrual/custom","accrual/run","approvals/reassign","assignments/[id]/end",
  "assignments","balance","cycles","delegations/revoke","delegations",
  "employees","future/[id]/cancel","future/[id]/convert","future",
  "grants","holidays","policies","preview","reconciliation/capture",
  "reconciliation/review","reconciliation","reconciliation/shifts",
  "requests/[id]/cancel","requests/[id]/decision","requests",
  "shift-changes/eligible","shift-changes","team-requests"
 ];
 const actor=read("lib/time-tracking/server.ts");
 assert.match(actor,/readWorkforcePermission/);
 assert.match(actor,/MODULE_PERMISSION_DENIED/);
 assert.match(actor,/opts\.mutating && !permission\.canEdit/);
 for(const route of names)assert.match(read("app/api/v1/leave/"+route+"/route.ts"),/ttActor\(/,route);
});

test("Time Tracking is restricted even for direct Supabase Data API access",()=>{
 const rls=read("supabase/migrations/20261109230226_tt_member_permissions_restrictive_rls.sql");
 assert.match(rls,/security definer/);
 assert.match(rls,/auth\.uid\(\)/);
 for(const command of ["select","insert","update","delete"])assert.match(rls,new RegExp("as restrictive for "+command));
 assert.match(rls,/tt_holidays_module_view_guard/);
 const server=read("lib/time-tracking/page-context.ts");
 assert.match(server,/canViewTimeOff/);
 assert.match(server,/canEditTimeOff/);
 assert.match(server,/canViewTimeTracking/);
 assert.match(server,/canEditTimeTracking/);
});

test("read-only employees lose mutation controls in the UI",()=>{
 assert.match(read("app/asistencia/ausencias/workspace.tsx"),/canEdit&&<section/);
 assert.match(read("app/asistencia/page.tsx"),/!ctx.canEditTimeTracking\?<section/);
 assert.match(read("app/asistencia/configuracion/page.tsx"),/ctx.canEditTimeTracking/);
 assert.match(read("app/teams/[organizationId]/settings/page.tsx"),/MemberModulePermissions/);
});

test("server-rendered Time Off history and Pocket shortcuts respect revocation",()=>{
 assert.match(read("app/time-off/ciclos/page.tsx"),/ctx\.canViewTimeOff/);
 assert.match(read("app/asistencia/ausencias/page.tsx"),/ctx\.canViewTimeOff/);
 assert.match(read("lib/pocket/workforce-access.ts"),/canViewTimeTracking:timeTracking\.canView/);
 assert.match(read("lib/pocket/workforce-access.ts"),/canViewTimeOff:timeOff\.canView/);
 assert.match(read("app/inicio/time-clock-widget.tsx"),/permission\?\.canView/);
 assert.match(read("app/mobile/pocket-modules.tsx"),/canViewTimeTracking/);
 assert.match(read("app/mobile/mobile-workday.tsx"),/canViewTimeOff/);
});
