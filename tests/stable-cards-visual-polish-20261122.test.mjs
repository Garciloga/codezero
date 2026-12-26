import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const source=(name)=>readFileSync(new URL('../'+name,import.meta.url),'utf8');
const css=source('app/stable-cards-visual-polish-20261122.css');
const layout=source('app/layout.tsx');
const living=source('app/garciloga-living-experience-20261024.css');
const glass=source('app/glass-enterprise.css');
const visible=source('app/garciloga-visible-motion-20261024.css');
const talent=source('app/organization-command.css');
const organizationPage=source('app/teams/[organizationId]/[section]/page.tsx');

test('stationary-card layer loads after Crystal Clean and does not change shell geometry',()=>{
  assert.ok(layout.indexOf('stable-cards-visual-polish-20261122.css')>layout.indexOf('crystal-clean-navigation-20261122.css'));
  assert.equal((css.match(/{/g)||[]).length,(css.match(/}/g)||[]).length);
  assert.match(css,/transition-property:background-color,border-color,box-shadow,color !important/);
  assert.match(css,/transform:none !important/);
  assert.match(css,/not\(\[draggable="true"\]\)/);
});

test('global hover no longer lifts or tilts card surfaces',()=>{
  assert.doesNotMatch(living,/rotateX\(1\.6deg\)/);
  assert.doesNotMatch(visible,/perspective\(1050px\)/);
  assert.doesNotMatch(glass,/a\.gx-panel\):hover\{transform:translateY/);
  assert.doesNotMatch(talent,/button\.gx-talent-person:hover\{[^}]*transform:/);
  assert.match(css,/\.published-course-card/);
  assert.match(css,/\.gx-function-card/);
  assert.match(css,/\.garciloga-3d-card/);
});

test('organization visual refinement keeps real content and functional diagram transforms',()=>{
  assert.match(organizationPage,/gx-organization-page/);
  assert.match(css,/gx-org-command\.gx-talent-map/);
  assert.match(css,/gx-talent-stats article/);
  assert.match(css,/data-appearance="dark"/);
  assert.match(css,/prefers-reduced-motion:reduce/);
  assert.match(css,/forced-colors:active/);
  assert.match(talent,/gx-command-canvas\{[^}]*transform-style:preserve-3d/);
  assert.match(talent,/gx-command-edge\{[^}]*transform-origin:0 50%/);
});
