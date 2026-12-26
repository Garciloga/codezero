import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const personal=read('app/inicio/orbit-home.tsx');
const team=read('app/inicio/orbit-team-home.tsx');
const platform=read('app/inicio/orbit-platform-home.tsx');
const admin=read('app/admin/page.tsx');
const css=read('app/inicio/orbit-action-hub.module.css');
const adminCss=read('app/admin/vision3-admin.module.css');
test('Master screen opt-in is scoped to personal, company, team and platform',()=>{
 assert.match(personal,/data-vision-master="personal"/);
 assert.match(team,/data-vision-master=\{view==="company"\?"enterprise":"team"\}/);
 assert.match(platform,/data-vision-master="platform"/);
 for(const value of ['personal','enterprise','team','platform'])assert.ok(css.includes('data-vision-master="'+value+'"'));
 assert.match(css,/:global\(\.gx-enterprise-layout\)/);
});
test('Admin mission control preserves server authorization and existing routes',()=>{
 assert.match(admin,/requireAdmin\(user\.id\)/);
 assert.match(admin,/operatorRole!=="owner"/);
 assert.match(admin,/className=\{"wrap admin-workspace "\+vision\.workspace\}/);
 assert.match(admin,/href="#vision3-admin-accounts"/);
 assert.match(admin,/href=\{supportOpsDraftEnabled\?'\/admin\/support':'#support-tickets'\}/);
 assert.match(admin,/id="vision3-admin-projects"/);
 assert.match(admin,/id="vision3-admin-accounts"/);
 for(const route of ['/admin/direccion','/admin/clients','/admin/companies','/admin/crm'])
  assert.ok(admin.includes('href="'+route+'"'),route);
 assert.match(admin,/import vision from '\.\/vision3-admin\.module\.css'/);
});
test('Visuals are local, responsive, theme-based and accessible',()=>{
 for(const [name,s] of [['Orbit',css],['Admin',adminCss]]) {
  assert.equal((s.match(/\{/g)||[]).length,(s.match(/\}/g)||[]).length,name+' braces');
  assert.match(s,/prefers-reduced-motion:reduce/);
  assert.match(s,/forced-colors:active/);
 }
 const phase=css.split('Garciloga Vision 3.0 / Phase 2')[1];
 assert.ok(phase);
 assert.doesNotMatch(phase,/!important|@import|url\(|display:none|pointer-events:none|overflow-x:hidden/);
 for(const token of ['--hub-green','--hub-ink','--hub-paper']) assert.ok(phase.includes(token),token);
 for(const token of ['--user-text','--user-surface','--user-accent'])assert.ok(adminCss.includes(token),token);
 assert.match(adminCss,/:focus-visible/);
 assert.match(adminCss,/max-width:650px/);
 assert.match(adminCss,/max-width:380px/);
});
test('The project build and visual suite run master screen contracts',()=>{
 const pkg=JSON.parse(read('package.json'));
 for(const key of ['prebuild','test:visual']) assert.ok(pkg.scripts[key].includes('garciloga-vision-3-master-screens.test.mjs'),key);
 assert.match(read('app/inicio/page.tsx'),/availableHomeViews/);
 assert.match(read('app/inicio/page.tsx'),/requireAdmin\(user\.id\)/);
});
