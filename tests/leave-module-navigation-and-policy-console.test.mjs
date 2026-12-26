import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");

test("Time Off root is separate from policies, reconciliation and delegated approvals",()=>{
 const root=read("app/asistencia/ausencias/page.tsx");
 const config=read("app/asistencia/ausencias/configuracion/page.tsx");
 const approvals=read("app/asistencia/ausencias/aprobaciones/page.tsx");
 const operations=read("app/asistencia/ausencias/operaciones/page.tsx");
 assert.match(root,/LeaveModuleNav/);
 assert.match(root,/LeaveWorkspace/);
 assert.doesNotMatch(root,/<LeaveAdminPanel/);
 assert.doesNotMatch(root,/<LeaveManagerDelegations/);
 assert.match(config,/ctx\.isAdmin/);
 assert.match(config,/<LeaveGuidedManagement[^>]*area="policies"/);
 const guided=read("app/asistencia/ausencias/guided-management.tsx");
 assert.match(guided,/<LeavePolicyConfigurator[^>]*organizationId=\{organizationId\}/);
 assert.match(guided,/<LeaveAdminPanel[^>]*mode="policies"/);
 assert.match(approvals,/ctx\.isManager/);
 assert.match(approvals,/view="approvals"/);
 assert.match(operations,/ctx\.isAdmin/);
 assert.match(operations,/<LeaveGuidedManagement[^>]*area="operations"/);
 assert.match(guided,/<LeaveAdminPanel[^>]*mode="operations"/);
});
test("manager delegate UI is confined to approvals view",()=>{
 const workspace=read("app/asistencia/ausencias/workspace.tsx");
 assert.match(workspace,/view==="self"&&<>/);
 assert.match(workspace,/canEdit&&isManager&&view==="approvals"&&<LeaveManagerDelegations/);
 assert.match(workspace,/isManager&&view==="approvals"&&<section/);
});
test("policy creator calls real authenticated backend without changing entitlements or payroll",()=>{
 const creator=read("app/asistencia/ausencias/policy-configurator.tsx");
 const api=read("app/api/v1/leave/policies/route.ts");
 assert.match(creator,/\/api\/v1\/leave\/policies/);
 assert.match(creator,/method:\s*"POST"/);
 assert.match(creator,/organizationId,\s*name:\s*name\.trim\(\),\s*category/);
 assert.match(creator,/jurisdictionCode:\s*jurisdiction/);
 assert.match(creator,/annual_entitlement:\s*12/);
 assert.match(creator,/annual_entitlement:\s*26/);
 assert.match(creator,/setFrequency\(counted\.has\(value\)/);
 assert.match(creator,/window\.dispatchEvent\(new Event\("leave:policies-updated"\)\)/);
 assert.match(api,/need:"admin"/);
 assert.match(api,/\.eq\("tenant_id",a\.org\)/);
 const panel=read("app/asistencia/ausencias/admin-panel.tsx");
 assert.match(panel,/addEventListener\("leave:policies-updated"/);
 assert.match(panel,/mode==="policies"/);
 assert.match(panel,/mode==="operations"/);
});
test("new routes do not bypass per-company authorization",()=>{
 const nav=read("app/asistencia/ausencias/module-nav.tsx");
 for(const path of ["configuracion","aprobaciones","operaciones"]){
  assert.match(nav,new RegExp('"/'+path+'"'));
 }
 const pages=["app/asistencia/ausencias/page.tsx",
 "app/asistencia/ausencias/configuracion/page.tsx",
 "app/asistencia/ausencias/aprobaciones/page.tsx",
 "app/asistencia/ausencias/operaciones/page.tsx"];
 for(const path of pages)assert.match(read(path),/asistenciaContext\(empresa,\s*['"]time_off['"]\)/);
 const workspaceNav=read("lib/navigation-workspaces.ts");
 assert.match(workspaceNav,/org&&c\.timeTracking/);
 assert.match(workspaceNav,/Time Off · Vacaciones y ausencias/);
 assert.match(workspaceNav,/Configurar políticas de Time Off/);
});
test("Time Off cards and input fields always retain readable light/dark contrast",()=>{
 const css=read("app/asistencia/ausencias/leave.module.css");
 assert.match(css,/--leave-ink:#17352d/);
 assert.match(css,/--leave-ink:#f1f9f5/);
 assert.match(css,/:global\(\[data-appearance="dark"\]\)/);
 assert.match(css,/\.page \.panel\{[^}]*color:var\(--leave-ink\)/);
 assert.match(css,/\.page \.form input:not\(\[type="checkbox"\]\)/);
 assert.match(css,/@media\(max-width:760px\)/);
 assert.match(css,/@media\(prefers-reduced-motion:reduce\)/);
});

test("canonical Time Off module owns top-level routes while legacy links remain supported",()=>{
 const moduleNav=read("app/asistencia/ausencias/module-nav.tsx");
 assert.match(moduleNav,/const base="\/time-off"/);
 for(const segment of ["","configuracion/","aprobaciones/","operaciones/"]){
  const canonical="app/time-off/"+segment+"page.tsx";
  const adapter=read(canonical);
  assert.match(adapter,/export \{default\} from/);
  assert.match(adapter,/export const dynamic="force-dynamic"/);
 }
 const nav=read("lib/navigation-workspaces.ts");
 assert.match(nav,/\/time-off\?empresa=/);
 assert.match(nav,/\/time-off\/configuracion\?empresa=/);
 const suite=read("lib/suite-navigation.ts");
 assert.match(suite,/path === '\/time-off'/);
});

test("manager inbox and HR policy console fetch only their own required services",()=>{
 const workspace=read("app/asistencia/ausencias/workspace.tsx");
 assert.match(workspace,/if\(view==="approvals"\)\{/);
 assert.match(workspace,/setTeam\(result\.requests\);/);
 assert.match(workspace,/if\(!isManager\)return;/);
 const admin=read("app/asistencia/ausencias/admin-panel.tsx");
 assert.match(admin,/mode==="policies"\?request<\{employees:Employee\[\]\}>/);
 assert.match(admin,/mode==="operations"&&\(!task\|\|task==="reconciliation"\)\?request<\{shifts:ReconciliationShift\[\]\}>/);
 assert.match(admin,/if\(mode==="operations"&&\(!task\|\|task==="reconciliation"\)\)void loadHistory/);
});

test("guided management isolates each task and preserves explicit save actions",()=>{
 const guided=read("app/asistencia/ausencias/guided-management.tsx");
 const admin=read("app/asistencia/ausencias/admin-panel.tsx");
 const creator=read("app/asistencia/ausencias/policy-configurator.tsx");
 assert.match(guided,/hidden=\{!policyVisible\}/);
 assert.match(guided,/hidden=\{t!==active\}/);
 assert.match(admin,/hidden=\{task==="accrual"\}/);
 assert.match(admin,/hidden=\{task==="assignments"\}/);
 for(const [task,component] of [["holidays","LeaveHolidayCalendars"],["shifts","LeaveShiftChangeReview"],["reassignment","LeaveManagerReassignment"]]){
  assert.ok(admin.includes('(!task||task==="'+task+'")&&<'+component));
 }
 assert.match(creator,/hidden=\{guidedView==="editor"\}/);
 assert.match(creator,/hidden=\{guidedView==="catalog"\}/);
 assert.match(creator,/onSubmit=\{e => void submit\(e\)\}/);
 assert.match(admin,/onClick=\{\(\)=>void run\(false\)\}/);
});
