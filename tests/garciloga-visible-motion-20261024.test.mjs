import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const motion=readFileSync(new URL('../app/garciloga-visible-motion-20261024.css',import.meta.url),'utf8');
const layout=readFileSync(new URL('../app/layout.tsx',import.meta.url),'utf8');
const pageMotion=readFileSync(new URL('../app/components/page-motion.tsx',import.meta.url),'utf8');

test('new motion layer is last, and leaves non-animated surfaces intact',()=>{
  assert.ok(layout.indexOf('garciloga-visible-motion-20261024.css')>
    layout.indexOf('garciloga-animation-contrast-hotfix-20261024.css'));
  assert.equal((motion.match(/{/g)||[]).length,(motion.match(/}/g)||[]).length);
  assert.match(motion, /@media \(prefers-reduced-motion: no-preference\)/);
  assert.doesNotMatch(motion, /opacity\s*:\s*0\s*;/);
});
test('staggered home entrance and live icons are genuine animations',()=>{
  assert.match(motion, /@keyframes g26-stage-arrive/);
  assert.match(motion, /@keyframes g26-aurora-drift/);
  assert.match(motion, /@keyframes g26-icon-float/);
  assert.match(motion, /@keyframes g26-accent-breathe/);
  assert.match(motion, /\.gx-home > \.gx-heading/);
  assert.match(motion, /\.gx-home > \.gx-kpis/);
  assert.match(motion, /\.gx-kpis > \.gx-kpi:nth-child\(4\)/);
  assert.match(motion, /animation: g26-aurora-drift 7s/);
});
test('routing becomes visible without a readability fade',()=>{
  assert.match(pageMotion, /translateY\(14px\)/);
  assert.match(pageMotion, /duration:180/);
  assert.match(pageMotion, /prefers-reduced-motion: reduce/);
  assert.doesNotMatch(pageMotion, /opacity:/);
});
test('hover remains stationary while accessibility and entry motion remain supported',()=>{
  assert.match(motion, /@media \(hover:hover\) and \(pointer:fine\)/);
  assert.doesNotMatch(motion, /perspective\(1050px\)/);
  assert.match(motion, /\.gx-dashboard-widget\):hover \{\s*box-shadow:/);
  assert.match(motion, /animation-timeline:view\(\)/);
  assert.match(motion, /@media \(prefers-reduced-motion: reduce\), print/);
  assert.match(motion, /animation:none!important/);
});
