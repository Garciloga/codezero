import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=(path)=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const css=read('app/garciloga-unified-experience-20261024.css');
const layout=read('app/layout.tsx');
const nav=read('app/components/mobile-tabs.tsx');
const shell=read('app/components/vivo-shell.tsx');

test('unified theme layer is final and keeps palette variables',()=>{
  assert.ok(layout.indexOf('garciloga-unified-experience-20261024.css')>layout.indexOf('desktop-readability-fix-20261024.css'));
  assert.match(css,/--g26-card-border:\s*color-mix\(in srgb, var\(--vivo-text\)/);
  assert.match(css,/--g26-shadow:/);
  assert.match(css,/background:var\(--vivo-surface\)/);
  assert.ok(!css.includes('color: white !important'),'no global forced white text');
  assert.equal((css.match(/\{/g)||[]).length,(css.match(/\}/g)||[]).length);
});

test('reference surfaces are consistent across six core areas',()=>{
  for(const selector of ['.gx-kpi','.gx-dashboard-widget','.published-courses-list','.g26-certificates-grid','.g26-skills-page','.g26-team-list'])assert.ok(css.includes(selector),selector);
  assert.match(read('app/courses/page.tsx'),/className="garciloga-course-art"/);
  assert.match(read('app/certificates/page.tsx'),/className="g26-certificates-grid"/);
  assert.match(read('app/competencies/page.tsx'),/className="wrap g26-skills-page[^"]*"/);
  assert.match(read('app/teams/page.tsx'),/className=\{styles\.teamList\}/);
  assert.match(read('app/teams/teams-entry.module.css'),/\.teamList a\s*\{/);
  assert.match(css,/\.published-courses-list\s*\{[^}]*grid-template-columns:repeat\(3,minmax\(0,1fr\)\)/s);
});

test('classic gates remain intact while Pocket also exposes an account tab',()=>{
  assert.match(nav,/const links=\[/);
  assert.match(nav,/coursesEnabled\?"\/courses":"\/practicar"/);
  assert.match(nav,/roleTrainingActive\?"\/positions"/);
  assert.match(nav,/className="gx-mobile-more"/);
  assert.match(nav,/const personal=mobileCenterEnabled\?\[/);
  assert.match(nav,/href:"\/profile"/);
  assert.match(nav,/href:"\/mobile\/modulos"/);
  assert.match(shell,/className="vivo-mobile-profile-shortcut" href="\/profile"/);
  assert.match(nav,/aria-current=\{item\.selected\?"page":undefined\}/);
  assert.match(shell,/coursesEnabled=\{academyLinks\.courses\}/);
  assert.match(css,/grid-template-columns:repeat\(5,minmax\(0,1fr\)\)/);
  assert.ok(!css.includes('.vivo-shell{padding-bottom:0!important}'));
});

test('desktop retains edge-to-edge shell and buttons/support remain functional',()=>{
  assert.match(css,/min-height:100dvh/);
  assert.match(css,/\.vivo-shell > \.vivo-sidebar/);
  assert.match(css,/\.gx-button/);
  assert.doesNotMatch(css,/\.gx-support-trigger\s*\{\s*display:none/);
  assert.match(css,/@media \(forced-colors:active\)/);
  assert.match(css,/@media \(prefers-reduced-motion:reduce\)/);
});
