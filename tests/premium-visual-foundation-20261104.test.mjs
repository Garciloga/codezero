import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=(p)=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const css=read('app/premium-foundation-desktop-20261104.css');
const layout=read('app/layout.tsx');

test('Visual 2.0 loads after the approved launch polish, not before user theme rules',()=>{
 const first="import './launch-premium-polish-20261104.css';";
 const next="import './premium-foundation-desktop-20261104.css';";
 assert.ok(layout.includes(first));
 assert.ok(layout.includes(next));
 assert.ok(layout.indexOf(next)>layout.indexOf(first));
});

test('Visual pass stays presentational and strictly scoped to authenticated UI',()=>{
 assert.equal((css.match(/\{/g)??[]).length,(css.match(/\}/g)??[]).length);
 assert.doesNotMatch(css,/!important|@import|url\(|background-image:|overflow-(x|y):\s*(clip|hidden)|transform:\s*scale\(/);
 assert.doesNotMatch(css,/\.public-site|\.public-login|\.public-header|\.brand-logo|\.brand-mark|\.platform-hero/);
 assert.doesNotMatch(css,/\.(?:tt-|crm-|prisma-|ppt-)[\w-]+/);
 assert.match(css,/html\[data-design="vivo"\] \.vivo-content/);
 assert.match(css,/var\(--user-accent/);
 assert.match(css,/var\(--user-surface/);
 assert.match(css,/var\(--user-text/);
 assert.match(css,/var\(--user-muted/);
});

test('Premium elements are readable and preserve validation and keyboard focus',()=>{
 for(const selector of ['.card','.inicio-card','.settings-entry','.vivo-table-scroll','.inicio-table','.usage-table']){
  assert.ok(css.includes(selector),'missing '+selector);
 }
 assert.match(css,/min-height:\s*44px/);
 assert.match(css,/:focus-visible/);
 assert.match(css,/\[aria-invalid="true"\]/);
 assert.match(css,/var\(--ds-error/);
 assert.match(css,/font-variant-numeric:\s*tabular-nums/);
 assert.match(css,/line-height:\s*1\.5/);
});

test('Motion and layout prioritize desktop without reducing mobile or high contrast access',()=>{
 assert.match(css,/@media screen and \(min-width:\s*1050px\)/);
 assert.match(css,/@media \(prefers-reduced-motion:\s*reduce\)/);
 assert.match(css,/@media \(forced-colors:\s*active\)/);
 assert.match(css,/transition:\s*none/);
 assert.match(css,/border-color:\s*CanvasText/);
 assert.doesNotMatch(css,/:active\s*\{\s*transform:\s*scale\(/);
});
