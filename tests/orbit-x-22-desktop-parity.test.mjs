import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const styles=source('app/orbit-x-22-desktop-parity.css');
const layout=source('app/layout.tsx');
const shell=source('app/components/vivo-shell.tsx');
const competency=source('app/components/enterprise/competency-panel.tsx');

test('desktop Orbit X 2.2 loads after approved mobile and 2.1 layers',()=>{
 const mobile=layout.indexOf('orbit-x-mobile-navigation-polish-20261028.css');
 const premium=layout.indexOf('orbit-x-premium-all-modules-20261028.css');
 const old=layout.indexOf('orbit-x-21-experience.css');
 const desktop=layout.indexOf('orbit-x-22-desktop-parity.css');
 assert.ok(mobile>=0&&mobile<premium&&premium<old&&old<desktop);
 assert.match(styles,/@media screen and \(min-width:901px\)/);
 assert.match(styles,/@media screen and \(max-width:900px\)/);
 assert.match(styles,/prefers-reduced-motion:reduce/);
 assert.match(styles,/forced-colors:active/);
});
test('desktop toolbar exposes avatar profile shortcut, existing real notices and language without duplicating search',()=>{
 assert.match(shell,/className="ox22-desktop-account"/);
 assert.match(shell,/href="\/profile" aria-label=\{shell\("Abrir mi perfil y ajustes"\)\}/);
 assert.doesNotMatch(shell,/className="ox22-desktop-toolbar-label"|ESPACIO DE TRABAJO/);
 assert.match(shell,/className="vivo-toolbar" aria-label=\{shell\("Herramientas de escritorio"\)\}/);
 assert.match(shell,/<NotificationBell userId=\{userId\}\/>/);
 assert.match(shell,/<NavigationSearch groups=\{searchGroups\}\/>/);
 assert.match(shell,/visibleWorkspaces.flatMap\(space=>navigationForWorkspace/);
 assert.match(styles,/position:sticky;top:0;z-index:50/);
 assert.match(styles,/\.ox22-desktop-account:focus-visible/);
});
test('desktop competency cards show canonical gaps and full table remains accessible',()=>{
 assert.match(competency,/orbit-competency-mobile/);
 assert.match(competency,/s\.gaps\.map/);
 assert.match(competency,/orbit-competency-desktop-table/);
 assert.match(competency,/Ver tabla analítica completa de competencias/);
 assert.match(competency,/aria-label="Competencias por evidencia"/);
 assert.match(competency,/orbit-competency-assignable/);
 assert.match(competency,/name="action" value="reinforce"/);
 assert.match(styles,/training-competency-panel \.orbit-competency-mobile/);
 assert.match(styles,/grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
 assert.match(styles,/\.orbit-competency-desktop-gaps:not\(\.orbit-competency-assignable\)/);
 assert.match(styles,/> \.orbit-competency-desktop-table \{display:none/);
});
test('PC components share responsive cards, inputs, controls and unchanged native functionality',()=>{
 for(const key of ['.gx-panel','.inicio-card','.published-course-card','.gx-dashboard-widget',
  '.detroid-player','.ox21-team-metrics','.ox21-notice-groups','.ox21-draft-recovery',
  '.gx-search-modal','.gx-support-trigger','.vivo-table-scroll','details.oxp-disclosure'])
  assert.ok(styles.includes(key),key);
 assert.match(styles,/max-width:1700px/);
 assert.match(styles,/resize:vertical/);
 assert.match(styles,/box-shadow:var\(--ox22-shadow\)/);
 assert.match(styles,/@media screen and \(min-width:901px\) and \(max-width:1199px\)/);
 assert.doesNotMatch(styles,/(?:display:none|visibility:hidden)[^}]*\.gx-support-trigger/);
});
