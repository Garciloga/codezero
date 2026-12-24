import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");

test("Time Off offers accessible multi-select absence catalog and batch save to policies",()=>{
 const ui=read("app/asistencia/ausencias/policy-configurator.tsx");
 const api=read("app/api/v1/leave/policies/route.ts");
 assert.match(ui,/selectedPresets/);
 // Rediseño fase 2: la tarjeta seleccionable usa el Checkbox accesible de app/ui.
 assert.match(ui,/<Checkbox className=\{s\.absencePresetPick\} isSelected=\{selected\}/);
 assert.match(ui,/Agregar seleccionadas a políticas/);
 assert.match(ui,/const addSelectedPresets = async/);
 assert.match(ui,/validateCustomLeavePolicy\(/);
 assert.match(ui,/method: "POST"/);
 assert.match(ui,/leave:policies-updated/);
 assert.match(ui,/Jurisdiction|jurisdiction/);
 assert.doesNotMatch(ui,/employee_time_off_policy_assignments/);
 assert.match(api,/need:"admin"/);
 assert.match(api,/\.eq\("tenant_id",a\.org\)/);
 assert.match(api,/validateCustomLeavePolicy/);
});

test("Time Off isolates optional rules in five accessible details and preserves real editor",()=>{
 const ui=read("app/asistencia/ausencias/policy-configurator.tsx");
 const groups=["Derechos y acumulación","Ciclos y prorrateos","Transferencia y vencimientos",
  "Solicitudes y comprobantes","Aprobaciones y equipo"];
 for(const group of groups)assert.ok(ui.includes(group),group);
 assert.equal((ui.match(/<details className=\{s\.policyDetails\}/g)||[]).length,5);
 assert.equal((ui.match(/<\/details>/g)||[]).length,5);
 assert.match(ui,/Guardar y agregar a políticas/);
 assert.match(ui,/submit = async/);
 assert.match(ui,/max_concurrent_absent_pct_in_dept/);
 const css=read("app/asistencia/ausencias/leave.module.css");
 assert.match(css,/\.presetSelectionBar/);
 assert.match(css,/\.policyDetails/);
 assert.match(css,/:focus-visible/);
});

test("Time Tracking separates everyday work rules from technical controls",()=>{
 const page=read("app/asistencia/configuracion/page.tsx");
 for(const group of ["Entrada, salida y retardos","Comida y descansos","Horas extra y banco de tiempo",
  "Verificación y controles","Opciones técnicas","Ajustes adicionales","Límites por tipo de jornada"])
  assert.ok(page.includes(group),group);
 assert.equal((page.match(/className=\{s\.policyAccordion\}/g)||[]).length,7);
 assert.match(page,/action=\{savePolicy\}/);
 assert.match(page,/action=\{assignPolicy\}/);
 assert.match(page,/¿A quién se aplica esta política\?/);
 assert.match(read("app/asistencia/asistencia.module.css"),/\.policyHowTo/);
});

test("Settings shortcuts only use authorized catalog entries, preserving role gating",()=>{
 const ui=read("app/ajustes/page.tsx");
 assert.match(ui,/quickPolicyLinks=groups\.flatMap/);
 assert.match(ui,/politicas-ausencias/);
 assert.match(ui,/item\.href/);
 assert.match(ui,/settings-policy-shortcuts/);
 assert.match(ui,/timeTracking:timeAccess/);
 const catalog=read("lib/settings-catalog.ts");
 assert.match(catalog,/if\(admin&&org&&c\.timeTracking\)/);
});
