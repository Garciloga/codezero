import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const component=read('app/components/workspace-switcher.tsx');
const css=read('app/components/workspace-switcher.module.css');

test('The dynamic glass selector retains authorized links and selection',()=>{
 assert.match(component,/data-style="dynamic-glass"/);
 assert.match(component,/options\.map\(option/);
 assert.match(component,/href=\{option\.href\}/);
 assert.match(component,/onClick=\{\(\)=>onSelect\(option\.id\)\}/);
 assert.match(component,/aria-current=\{active\?'true':undefined\}/);
 assert.match(component,/organizations\.length>1/);
});

test('Workspace labels remain available in four supported languages',()=>{
 for(const locale of ['es','en','pt','fr']){
  assert.match(component,new RegExp('\\b'+locale+':\\{heading:'));
 }
 assert.match(component,/copy\[option\.id\]/);
});

test('Glass foreground follows sidebar contrast token, not dark content text',()=>{
 assert.match(css,/--glass-ink:var\(--vivo-sidebar-text,#fff\)/);
 assert.match(css,/\.heading strong\{[^}]*color:var\(--glass-ink\)/s);
 assert.match(css,/\.heading small\{[^}]*color:color-mix\(in srgb,var\(--glass-ink\)/s);
 assert.doesNotMatch(css,/--text-primary|--vivo-muted/);
 assert.match(css,/backdrop-filter:blur\(16px\)/);
});

test('Touch targets, desktop rail, theme accessibility and motion are preserved',()=>{
 const heights=[...css.matchAll(/min-height:(\d+)px/g)].map(m=>Number(m[1]));
 assert.ok(heights.length>0&&heights.every(h=>h>=44),'touch targets >=44px: '+heights);
 assert.match(css,/@media\(max-width:900px\)/);
 assert.match(css, /data-menu-density="compact"/);
 assert.match(css,/@media\(prefers-reduced-motion:reduce\)/);
 assert.match(css,/@media\(forced-colors:active\)/);
 assert.match(css,/:focus-visible/);
});
