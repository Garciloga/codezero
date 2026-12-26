import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const stylesheet=fs.readFileSync(new URL('../app/mobile-polish-20261011.css',import.meta.url),'utf8');
const global=fs.readFileSync(new URL('../app/globals.css',import.meta.url),'utf8');
const bell=fs.readFileSync(new URL('../app/components/notification-bell.tsx',import.meta.url),'utf8');
test('mobile notification panel is an independently sized overlay rather than compressed toolbar flex content',()=>{
 assert.match(stylesheet,/\.vivo-toolbar \.notification-bell\s*\{[^}]*position:relative/s);
 assert.match(stylesheet,/\.vivo-toolbar \.notification-popover\s*\{[^}]*position:absolute/s);
 assert.match(stylesheet,/width:min\(360px,calc\(100vw - 32px\)\)/);
 assert.match(stylesheet,/max-height:min\(60dvh,470px\)/);
 assert.match(stylesheet,/\.vivo-toolbar\s*\{\s*display:grid/s);
 assert.match(bell,/className="card notification-popover"/);
 assert.match(global,/@import "\.\/mobile-polish-20261011\.css"/);
});
test('accessibility and custom brand palette are preserved',()=>{
 assert.match(stylesheet,/:focus-visible/);
 assert.match(stylesheet,/prefers-reduced-motion:reduce/);
 assert.match(stylesheet,/var\(--vivo-surface\)/);
 assert.doesNotMatch(stylesheet, /white-space:nowrap;[^}]*notification-popover/s);
});

test('enterprise card sizing cannot shrink the desktop notice overlay to its trigger',()=>{
 const scope='html[data-design="vivo"] .vivo-content .vivo-toolbar .notification-bell .notification-popover {';
 const declarations=stylesheet.split(scope)[1]?.split('}')[0]??'';
 assert.match(declarations,/width:min\(360px,calc\(100vw - 32px\)\) !important/);
 assert.match(declarations,/max-width:calc\(100vw - 32px\) !important/);
 assert.match(declarations,/max-inline-size:calc\(100vw - 32px\) !important/);
 assert.match(declarations,/background:var\(--vivo-surface\) !important/);
 const narrow=stylesheet.split(scope)[2]?.split('}')[0]??'';
 assert.match(narrow,/max-width:calc\(100vw - 24px\) !important/);
 assert.match(narrow,/max-inline-size:calc\(100vw - 24px\) !important/);
});
