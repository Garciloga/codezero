import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const ui=readFileSync("app/components/enterprise-home-personalizer.tsx","utf8");
const css=readFileSync("app/enterprise-home-personalizer.css","utf8");
const a11y=readFileSync("app/ux-accessibility-mobile.css","utf8");
const manager=readFileSync("app/inicio/manager-home.tsx","utf8");
const company=readFileSync("app/inicio/company-home.tsx","utf8");
const layout=readFileSync("app/layout.tsx","utf8");

test("manager and company use separate per-org and per-account preferences",()=>{
  assert.match(manager,/EnterpriseHomePersonalizer view="manager" organizationId=\{data\.base\}/);
  assert.match(company,/EnterpriseHomePersonalizer view="company" organizationId=\{data\.base\}/);
  assert.match(ui,/dataset\.appearanceKey/);
  assert.match(ui,/encodeURIComponent\(organizationId\)/);
  assert.match(ui,/\+":"\+view/);
});
test("critical KPIs, alerts and license metrics are not hidden by optional controls",()=>{
  assert.match(manager,/aria-label="Resumen del equipo"/);
  assert.match(manager,/className="inicio-card alert" aria-labelledby="alertas-title"/);
  assert.match(company,/aria-label="Resumen de la empresa"/);
  assert.match(company,/Licencias no disponibles/);
  assert.doesNotMatch(css,/\[data-ux-[^\]]+="false"\][^\n]*(?:\.inicio-hero|\.inicio-kpis|\.inicio-card\.alert|\.inicio-next)/);
});
test("customizable sections are declared in actual role views",()=>{
  for(const name of ["gx-enterprise-heatmap","gx-enterprise-coaching"])assert.ok(manager.includes(name));
  for(const name of ["gx-enterprise-role-progress","gx-enterprise-quick-links","gx-enterprise-impact"])assert.ok(company.includes(name));
  for(const type of ["heatmap","coaching","roleProgress","quickLinks","impact","compact"])assert.ok(css.includes("data-ux-"+type.replace(/[A-Z]/g, x=>"-"+x.toLowerCase())));
});
test("enterprise personalization is opt-in and local to a browser",()=>{
  assert.match(ui,/<Checkbox key=\{field\} isSelected=\{prefs\[field\]\}/); // Checkbox de app/ui: mismas casillas de preferencia
  assert.match(ui,/localStorage\.setItem\(keyFor\(view,organizationId\),JSON\.stringify\(next\)\)/);
  assert.doesNotMatch(ui,/fetch\(|supabase|service_role/);
  for(const locale of ["es","en","pt","fr"])assert.match(ui,new RegExp("\\b"+locale+":\\{"));
});
test("keyboard access, touch dimensions and horizontal tables retain functionality",()=>{
  assert.match(css,/focus-visible/);
  assert.match(a11y,/min-height:44px/);
  assert.match(a11y,/overflow-x:auto/);
  assert.match(a11y,/prefers-reduced-motion/);
  assert.match(a11y,/prefers-contrast:more/);
  assert.match(manager,/tabIndex=\{0\}/);
  assert.match(manager,/aria-label="Tabla de personas y avance, desplazable horizontalmente"/);
  assert.match(company,/role="progressbar"/);
  assert.match(company,/aria-valuenow=\{Math\.min\(used,limit\)\}/);
});
test("accessibility and enterprise layer loaded after mobile and scheduled appearance",()=>{
  const a=layout.indexOf('import "./theme-schedule-android-20261022.css"');
  const b=layout.indexOf('import "./enterprise-home-personalizer.css"');
  const c=layout.indexOf('import "./ux-accessibility-mobile.css"');
  assert.ok(a!==-1&&a<b&&b<c);
});
