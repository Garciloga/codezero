import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const paths=[
  "app/components/enterprise/enterprise-suite-360.module.css",
  "app/components/enterprise/enterprise-course-operations.module.css",
  "app/components/enterprise/enterprise-intelligence.module.css",
  "app/bi/[organizationId]/bi-dashboard.module.css",
  "app/business/operations/[organizationId]/ops.module.css",
  "app/components/detroid/experience/decision-tree.module.css",
  "app/components/detroid/experience/enterprise-dashboard.module.css",
  "app/components/prisma-analytics/prisma-analytics.module.css",
  "app/components/prisma-team-decision-map/team-decision-map.module.css",
  "app/talent/operaciones/panel.module.css",
  "app/talent/empresa/[organizationId]/search.module.css",
  "app/talent/candidate/[organizationId]/portal.module.css",
  "app/talent/on-demand/portal/portal.module.css",
  "app/talent/inteligencia/workforce.module.css",
  "app/asistencia/asistencia.module.css",
  "app/desempeno/desempeno.module.css",
  "app/suite-desarrollo/suite.module.css",
  "app/mi-evolucion/page.module.css",
  "app/components/nara-assistant.module.css",
  "app/mobile/mobile-journey.module.css",
  "app/teams/[organizationId]/person/[userId]/employee-profile-360.module.css",
  "app/components/enterprise/enterprise-live-missions.module.css",
  "app/components/enterprise/enterprise-performance-dossier.module.css",
  "app/components/enterprise/enterprise-person-dossier.module.css",
  "app/admin/crm/crm-owner-premium.css",
  "app/admin/crm/headhunting/headhunting.css",
  "app/internal/finance/finops/finops.css",
  "app/ajustes/ajustes.css",
  "app/visual-2-2-public-experience.css",
  "app/visual-2-2-mobile-parity.css"
];
const marker='Garciloga Vision 3.0 · platform-wide';
test('Vision 3 platform-wide reaches 30 scoped style surfaces',()=>{
 assert.equal(paths.length,30);assert.equal(new Set(paths).size,30);
 for(const p of paths){const css=read(p);assert.ok(css.includes('Garciloga Vision 3.0'),p);assert.equal((css.match(/\{/g)||[]).length,(css.match(/\}/g)||[]).length,p+' braces');}
});
test('Semantics and accessibility remain intact in the new local layer',()=>{
 for(const p of paths.slice(0,24)){
  const css=read(p),newCss=css.slice(css.lastIndexOf('Garciloga Vision 3.0 ·'));
  assert.match(newCss,/--v3m-accent/,p);
  assert.match(newCss,/forced-colors:active/,p);
  assert.match(newCss,/prefers-reduced-motion:reduce/,p);
  assert.doesNotMatch(newCss,/!important|display\s*:\s*none|pointer-events\s*:\s*none|overflow-x\s*:\s*hidden|transform\s*:\s*scale\(/,p);
 }
 for(const p of paths.slice(24,29)){
  const css=read(p),part=css.slice(css.lastIndexOf(marker));
  assert.match(part,/forced-colors:active/);assert.match(part,/prefers-reduced-motion:reduce/);
  assert.match(part,/--user-accent/);assert.doesNotMatch(part,/!important|display\s*:\s*none|pointer-events\s*:\s*none/);
 }
});
test('Build and visual test scripts include previous staged phases',()=>{
 const pkg=JSON.parse(read('package.json'));
 for(const name of ['prebuild','test:visual'])for(const mark of ['garciloga-vision-3-foundation.test.mjs','garciloga-vision-3-master-screens.test.mjs','garciloga-vision-3-platform-wide.test.mjs'])assert.ok(pkg.scripts[name].includes(mark),name+': '+mark);
 assert.match(read('app/inicio/page.tsx'),/requireAdmin\(user\.id\)/);
 assert.match(read('app/admin/page.tsx'),/operatorRole!=="owner"/);
});
test('Public/mobile styles protect identity, route and scroll behaviors',()=>{
 const publicCss=read('app/visual-2-2-public-experience.css');const mobile=read('app/visual-2-2-mobile-parity.css');
 const p=publicCss.slice(publicCss.lastIndexOf(marker));
 // A later, dedicated phone-dock phase owns those controls. Scope this original
 // platform-wide contract to its own CSS section, not unrelated later work.
 const mobilePhase=mobile.slice(mobile.lastIndexOf(marker));
 const m=mobilePhase.split('/* Garciloga Vision 3.0 · Mobile refinement')[0];
 assert.doesNotMatch(p,/brand-logo|brand-mark|logo\s*:/);
 assert.doesNotMatch(m,/garciloga-mobile-tabs|vivo-mobile-navigation|safe-area-inset-bottom/);
 assert.match(m,/overflow-x:auto/);assert.match(m,/min-height:48px/);
});
