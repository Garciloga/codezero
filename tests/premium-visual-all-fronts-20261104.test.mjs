import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const shell=read('app/premium-workspace-shell-20261104.css');
const home=read('app/premium-home-settings-20261104.css');
const enterprise=read('app/premium-enterprise-20261104.css');
const attendance=read('app/asistencia/asistencia.module.css');
const layout=read('app/layout.tsx');
const pages=['app/premium-foundation-desktop-20261104.css','app/premium-workspace-shell-20261104.css','app/premium-home-settings-20261104.css','app/premium-enterprise-20261104.css'];
test('All four premium layers load in order after the existing launch CSS',()=>{
 let prior=layout.indexOf("import './launch-premium-polish-20261104.css';");
 assert.ok(prior>=0);
 for(const p of pages){
  const imp="import './"+p.replace(/^app\//,'')+"';";
  const pos=layout.indexOf(imp);
  assert.ok(pos>prior,'missing or out of order: '+imp);
  prior=pos;
 }
});
test('Every new visual layer is presentational, balanced and brand-compatible',()=>{
 for(const p of pages){
  const css=read(p);
  assert.equal((css.match(/\{/g)||[]).length,(css.match(/\}/g)||[]).length,p+' balanced');
  assert.doesNotMatch(css,/!important|@import|url\(|zoom\s*:|overflow-x:\s*(hidden|clip)|display:\s*none|pointer-events:\s*none|transform:\s*scale\(/,p);
  assert.ok(css.includes('html[data-design="vivo"]'),p+' private themed app');
  assert.match(css,/@media \(forced-colors:\s*active\)/,p+' high contrast');
 }
 assert.match(shell,/--vivo-sidebar-text/);
 assert.match(home,/--user-accent/);
 assert.match(enterprise,/--user-accent/);
});
test('Desktop shell keeps current logo, route and mobile nav behavior',()=>{
 assert.match(shell,/\.vivo-sidebar nav a\[aria-current="page"\]/);
 assert.match(shell,/\.vivo-sidebar nav a:focus-visible/);
 assert.match(shell,/@media screen and \(min-width:1050px\)/);
 assert.match(shell,/@media \(prefers-reduced-motion:reduce\)/);
 assert.doesNotMatch(shell,/\.brand-logo|\.brand-mark|\.vivo-mobile-navigation|\.garciloga-mobile-tabs/);
});
test('Home cards, hero and Settings retain dashboard semantics',()=>{
 for(const c of ['.inicio-hero','.inicio-hero .inicio-kpi','.inicio-card','.inicio-table','.settings-hub','.settings-entry'])assert.ok(home.includes(c),'missing '+c);
 assert.match(home,/\.inicio-hero \.inicio-kpi\s*\{[\s\S]*?border-color:transparent/);
 assert.match(home,/@media \(prefers-reduced-motion:reduce\)/);
 assert.doesNotMatch(home,/\.inicio-cell\.(high|mid|low)|\.inicio-heat|\.inicio-bar>i/);
});
test('Enterprise focus includes Harkat, finance and team analytics without touching ratings',()=>{
 for(const c of ['.finops-page','.admin-workspace','.crm-owner-ui','.harkat-circuit','.harkat-headhunter','.g26-teams-page','.competency-matrix-scroll'])assert.ok(enterprise.includes(c),'missing '+c);
 assert.match(enterprise,/font-variant-numeric:tabular-nums/);
 assert.doesNotMatch(enterprise,/\.competency-cell|\.inicio-cell|\.harkat-alert|\.crm-deal\.(won|lost)/);
});
test('Time Tracking styling leaves punch state machine and recorded duration intact',()=>{
 for(const c of ['.page','.panel','.homeClock','.homeClockTimer','.tableWrap','.btnBig'])assert.ok(attendance.includes(c),'missing '+c);
 assert.match(attendance,/--tt2-shadow/);
 assert.match(attendance,/@media\(prefers-reduced-motion:reduce\)/);
 assert.match(attendance,/@media\(forced-colors:active\)/);
 const punches=read('app/asistencia/checada.tsx');
 assert.match(punches,/CLOCK_IN/);
 assert.match(punches,/CLOCK_OUT/);
 assert.match(punches,/BREAK_START/);
 assert.match(punches,/BREAK_END/);
});
