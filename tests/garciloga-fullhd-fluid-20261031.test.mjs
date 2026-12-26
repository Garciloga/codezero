import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const css=read('app/garciloga-fullhd-fluid-20261031.css');
const layout=read('app/layout.tsx');
const motion=read('app/components/page-motion.tsx');

test('Full HD and fluency layer loads last without disturbing Android header fixes',()=>{
 const android=layout.indexOf('android-header-shell-rescue-20261030.css');
 const fullhd=layout.indexOf('import "./garciloga-fullhd-fluid-20261031.css"');
 // The global Full HD cascade was rolled back after screenshots exposed regressions.
 assert.ok(android>=0 && fullhd===-1);
 assert.equal((css.match(/\{/g)??[]).length,(css.match(/\}/g)??[]).length);
 assert.match(css,/html\[data-design="vivo"\]/);
 assert.doesNotMatch(css.replace(/\/\*[\s\S]*?\*\//g,''),/1920px|1080px|image-rendering:\s*pixelated|transition:\s*all|will-change:/);
});

test('theme colors, fine typography, keyboard focus and vector charts are responsive',()=>{
 assert.match(css,/--user-text,var\(--vivo-text\)/);
 assert.match(css,/data-appearance="dark"/);
 assert.match(css,/prefers-contrast:more/);
 assert.match(css,/text-rendering:optimizeLegibility/);
 assert.match(css,/font-variant-numeric:tabular-nums/);
 assert.match(css,/shape-rendering:geometricPrecision/);
 assert.match(css,/vector-effect:non-scaling-stroke/);
 assert.match(css,/height:auto/);
 assert.match(css,/:focus-visible/);
 assert.match(css,/--vivo-focus/);
});

test('Android and coarse touch avoid costly perpetual motions and excessive blur',()=>{
 assert.match(css,/@media \(hover:none\) and \(pointer:coarse\)/);
 assert.match(css,/prefers-reduced-data:reduce/);
 assert.match(css,/\.gx-role/);
 assert.match(css,/\.gx-kpi-icon svg/);
 assert.match(css,/\.gx-home > :is/);
 assert.match(css,/animation:none !important/);
 assert.match(css,/\[data-glass-effects="opaque"\]/);
 assert.match(css,/\[data-glass-effects="subtle"\]/);
 assert.match(css,/backdrop-filter:none/);
 assert.match(css,/prefers-reduced-motion:reduce/);
});

test('route transition stays available on desktop, not on Android or data saver',()=>{
 assert.match(motion,/matchMedia\('\(hover:none\) and \(pointer:coarse\)'\)/);
 assert.match(motion,/prefers-reduced-motion: reduce/);
 assert.match(motion,/connection\?\.saveData/);
 assert.match(motion,/if\(reduced\|\|touch\|\|saveData\)return/);
 assert.match(motion,/translateY\(14px\)/);
 assert.match(motion,/duration:180/);
 assert.doesNotMatch(motion,/opacity:/);
});
