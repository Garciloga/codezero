import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const css = read('app/garciloga-living-experience-20261024.css');
const layout = read('app/layout.tsx');
const shell = read('app/components/vivo-shell.tsx');
const header = read('app/components/public-header.tsx');

function includesAll(text, parts) {
  for (const part of parts) assert.ok(text.includes(part), 'Missing contract: ' + part);
}
test('real brand G preserves identity across workspace navigation without blocking its animation', () => {
  includesAll(shell,['className="vivo-logo g-brand-interactive"','<AnimatedBrand/>','<AnimatedBrand compact/>']);
  assert.ok(!shell.includes('<AnimatedBrand key={path}/>'), 'Navigation must not remount brand on every route');
  includesAll(header,['className="public-brand g-brand-interactive"','<AnimatedBrand key={pathname}/>']);
  includesAll(css,['@keyframes g-live-logo-enter','@keyframes g-live-mint-reveal','.g-brand-interactive > .brand-logo','animation:g-live-logo-enter','animation:g-live-mint-reveal','rotateY(-9deg)','hover:hover','pointer:fine',':focus-visible']);
  assert.ok(!css.includes('animation:g-live-logo-enter 1050ms var(--g-live-ease) both;'), 'Entrance must release transforms to hover');
});
test('large G watermark respects light/dark, reading contrast and mobile', () => {
  includesAll(css,['width:clamp(510px,72vw,1080px)','--garciloga-g-aurora-opacity:.215','--garciloga-g-aurora-opacity:.29','--garciloga-g-aurora-opacity:.15','--garciloga-g-aurora-opacity:.2','mask-image:linear-gradient','main.wrap.inicio-page::before','.gx-heading.gx-executive-hero::before','pointer-events:none','position:relative;z-index:1']);
});
test('the ten visual upgrades use real data, design tokens and accessible controls', () => {
  includesAll(css,['--g-live-emerald','--g-live-mint','--g-live-blue','--g-live-violet','--g-live-amber','--g-live-stroke','--g-live-elevation','--g-live-elevation-raised','--g-live-foreground','--g-live-secondary','font-variant-numeric:tabular-nums','progress::-webkit-progress-value','@keyframes g-live-card-enter','@keyframes g-live-reveal','details[open]','min-height:44px','overscroll-behavior-x:contain']);
  assert.ok(!css.includes('perspective(1050px)') && !css.includes('rotateX(1.6deg)'), 'Card hover must not tilt');
  assert.equal(css.split('{').length,css.split('}').length,'Unbalanced CSS');
  assert.ok(!css.includes('overflow-x:visible!important'), 'No forced horizontal scrollbar');
  assert.ok(!css.includes('color:#fff!important'), 'No forced text contrast overrides');
});
test('responsive Android WebView and safety modes remain intact', () => {
  includesAll(css,['@media (max-width:900px)','@media (max-width:420px)','@media (prefers-reduced-motion:reduce)','@media (prefers-contrast:more)','@media (forced-colors:active)','@media print','animation:none!important','transform:none!important']);
  assert.ok(layout.indexOf('garciloga-living-experience-20261024.css') > layout.indexOf('garciloga-proposal-f-brand.css'));
  const native = read('mobile/android/app/build.gradle.kts');
  assert.ok(native.includes('https://codezero-nine.vercel.app'), 'Android WebView URL must stay production');
  includesAll(read('app/garciloga-proposal-f-brand.css'),['url("/brand-g.svg")']);
});
