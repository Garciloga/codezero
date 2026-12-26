import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const css=readFileSync(new URL('../app/mobile-viewport.css',import.meta.url),'utf8');
const workflow=readFileSync(new URL('../.github/workflows/android-apk.yml',import.meta.url),'utf8');

function selectorLine(marker){
 const at=css.indexOf(marker);
 assert.notEqual(at,-1,'Expected mobile navigation CSS selector');
 return css.slice(at,css.indexOf('\n',at));
}

test('F3 CSS: mobile nav cannot inherit a negative maximum height',()=>{
 const rule=selectorLine('html[data-design="vivo"] .vivo-shell .vivo-mobile-navigation[open]>nav{');
 assert.match(rule,/max-height:max\(0px,min\(580px,68dvh,calc\(/);
 assert.match(rule,/var\(--gx-visible-height,100dvh\) - 160px/);
});

test('F3 CSS: landscape IME nav never forces a minimum 112px overlap',()=>{
 const rule=selectorLine('html[data-design="vivo"][data-mobile-keyboard="true"] .vivo-shell .vivo-mobile-navigation[open]>nav{');
 assert.match(rule,/max-height:max\(0px,min\(580px,68dvh,calc\(/);
 assert.match(rule,/var\(--gx-visible-height,100dvh\) - 116px/);
 assert.doesNotMatch(rule,/max-height:max\(112px/);
});

test('F3 CSS: dock is hidden when mobile IME owns visible viewport',()=>{
 assert.match(css,/html\[data-mobile-keyboard="true"\] \.garciloga-mobile-tabs,html\[data-mobile-keyboard="true"\] \.gx-support-trigger\{display:none!important\}/);
 assert.match(css,/html\[data-design="vivo"\]\[data-mobile-keyboard="true"\] \.vivo-shell\{padding-bottom:0\}/);
});

test('F3 CI: PR #287 opts out of Android runner usage',()=>{
 assert.match(workflow,/if: \$\{\{ github\.event_name != 'pull_request' \|\| github\.head_ref != 'feat\/orbit-x-f3-mobile-android' \}\}/);
 assert.match(workflow,/name: Assemble debug APK/);
});

test('F3 CI: other Android PRs and normal release pushes remain enabled',()=>{
 assert.match(workflow,/pull_request:/);
 assert.match(workflow,/branches:\s*\n\s*- release\/garciloga-lote-20261011/);
 assert.match(workflow,/workflow_dispatch:/);
 assert.match(workflow,/gradle --no-daemon --stacktrace :app:assembleDebug/);
});

test('F3 CI: workflow never deploys to production or publishes release binaries',()=>{
 assert.doesNotMatch(workflow,/:app:assembleRelease|:app:publish|vercel deploy|deployments\/create/);
});
