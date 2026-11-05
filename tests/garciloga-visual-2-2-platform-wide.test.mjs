import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const layout = read('app/layout.tsx');
const global = read('app/visual-2-2-enterprise-wide.css');
const publicCss = read('app/visual-2-2-public-experience.css');
const mobile = read('app/visual-2-2-mobile-parity.css');
const moduleFiles = [
 'app/components/enterprise/enterprise-suite-360.module.css',
 'app/talent/operaciones/panel.module.css',
 'app/bi/[organizationId]/bi-dashboard.module.css',
 'app/business/operations/[organizationId]/ops.module.css',
 'app/components/detroid/experience/experience-surface.module.css',
 'app/admin/crm/headhunting/headhunting.css',
];

test('Visual 2.2 is loaded after previous release without changing routing', () => {
 const prior="import './visual-2-1-fluid-quality-20261104.css';";
 assert.ok(layout.includes(prior));
 let index=layout.indexOf(prior);
 for(const path of [
  'visual-2-2-enterprise-wide.css',
  'visual-2-2-public-experience.css',
  'visual-2-2-mobile-parity.css'
 ]){
  const next="import './"+path+"';";
  const at=layout.indexOf(next);
  assert.ok(at>index,path+' should follow previous release');
  index=at;
 }
});

test('All platform-wide CSS is balanced, thematic and presentation-only', () => {
 for(const [name,css] of [['enterprise',global],['public',publicCss],['mobile',mobile]]){
  assert.equal((css.match(/\{/g)||[]).length,(css.match(/\}/g)||[]).length,name);
  assert.match(css,/html\[data-design="vivo"\]/);
  assert.doesNotMatch(css,/!important|@import|url\(|zoom\s*:|pointer-events:\s*none|overflow-x:\s*(hidden|clip)|display:\s*none|transform:\s*scale\(/,name);
  assert.match(css,/@media \(forced-colors:\s*active\)/);
  assert.match(css,/@media \(prefers-reduced-motion:\s*reduce\)/);
 }
 assert.match(global,/--user-accent/);
 assert.match(global,/--user-surface/);
 assert.match(global,/--user-text/);
 assert.match(publicCss,/--user-accent/);
 assert.doesNotMatch(global,/\.public-site/);
 assert.doesNotMatch(publicCss,/\.vivo-sidebar/);
});

test('Shared enterprise language reaches normal modules without altering signal colors',()=>{
 for(const selector of [
  '.gx-panel','.gx-dashboard-widget','.published-course-card',
  '.training-competency-panel','.mixed-level','.admin-user',
  '.vivo-table-scroll','.crm-table-wrap','.gx-button'
 ])assert.ok(global.includes(selector),selector);
 assert.doesNotMatch(global,/\.competency-cell|\.inicio-heat|\.decision-node|\.prisma-node/);
 assert.match(global,/:focus-visible/);
 assert.match(global,/\[aria-invalid="true"\]/);
 assert.match(global,/\[aria-busy="true"\]/);
});

test('Public coverage includes landing, solutions, pricing, leads and login',()=>{
 for(const selector of [
  '.public-home','.public-pricing','.suite-overview','.public-login',
  '.suite-lead-form','.public-nav','.public-footer','.public-plan'
 ])assert.ok(publicCss.includes(selector),selector);
 assert.doesNotMatch(publicCss,/\.public-brand|\.brand-logo|\.animated-brand/);
 assert.match(publicCss,/@media screen and \(max-width:767px\)/);
});

test('Android has dedicated mobile layout, safe areas and independently scrollable tables',()=>{
 assert.match(mobile,/@media screen and \(max-width:900px\)/);
 assert.match(mobile,/@media screen and \(max-width:600px\)/);
 assert.match(mobile,/@media screen and \(max-width:380px\)/);
 assert.match(mobile,/safe-area-inset-bottom/);
 assert.match(mobile,/font-size:16px/);
 assert.match(mobile,/min-height:48px/);
 assert.match(mobile,/overflow-x:auto/);
 assert.match(mobile,/overscroll-behavior-inline:contain/);
 assert.doesNotMatch(mobile,/\.vivo-mobile-navigation|\.vivo-mobile-tabs/);
});

test('Local visual refinements include Talent, BI, Operations, Academy, decision experience and Harkat',()=>{
 for(const file of moduleFiles){
  const css=read(file);
  assert.ok(css.includes('Visual 2.2'),file);
  assert.equal((css.match(/\{/g)||[]).length,(css.match(/\}/g)||[]).length,file);
  assert.match(css,/@media\(forced-colors:active\)/,file);
  assert.doesNotMatch(css.slice(css.lastIndexOf('Visual 2.2')), /!important|@import|url\(|overflow-x:\s*(hidden|clip)|pointer-events:\s*none|transform:\s*scale\(/,file);
 }
 assert.match(read(moduleFiles[1]),/max-width:none/);
 assert.match(read(moduleFiles[2]),/max-width:none/);
 assert.match(read(moduleFiles[3]),/max-width:none/);
 assert.match(read(moduleFiles[0]),/\.shell\{width:100%;max-width:none/);
 assert.match(read(moduleFiles[4]),/\.status\{/);
 assert.match(read(moduleFiles[5]),/\.hh-kpis/);
});
