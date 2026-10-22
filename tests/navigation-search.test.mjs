import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const search=readFileSync("app/components/navigation-search.tsx","utf8");
const shell=readFileSync("app/components/vivo-shell.tsx","utf8");
const layout=readFileSync("app/layout.tsx","utf8");
const css=readFileSync("app/navigation-search.css","utf8");

test("navigation search indexes only destinations already present in the authenticated menu",()=>{
  assert.match(shell,/NavigationSearch groups=\{groups\}/);
  assert.match(search,/groups\.flatMap\(/);
  assert.doesNotMatch(search,/fetch\(|supabase|service_role|\/api\//);
});
test("keyboard shortcut and keyboard navigation have explicit handlers",()=>{
  assert.match(search,/event\.ctrlKey\|\|event\.metaKey/);
  assert.match(search,/event\.key\.toLowerCase\(\)===\"k\"/);
  for(const key of ["Escape","Tab","ArrowDown","ArrowUp","Enter"])assert.ok(search.includes(`event.key==="${key}"`));
});
test("modal includes accessible role, label, focus handling and close control",()=>{
  assert.match(search,/role="dialog" aria-modal="true"/);
  assert.match(search,/aria-labelledby="gx-search-heading"/);
  assert.match(search,/input\.current\?\.focus\(\)/);
  assert.match(search,/trigger\.current\?\.focus\(\)/);
  assert.match(search,/aria-label=\{words\.close\}/);
});
test("navigation supports the platform's four languages without external services",()=>{
  for(const code of ["es","en","pt","fr"])assert.match(search,new RegExp(`\\b${code}:\\{`));
});
test("style follows appearance tokens, touch targets, reduced motion, and safe-area insets",()=>{
  assert.match(layout,/import "\.\/navigation-search\.css"/);
  assert.match(css,/--vivo-surface/);
  assert.match(css,/--vivo-text/);
  assert.match(css,/min-height:44px/);
  assert.match(css,/safe-area-inset-top/);
  assert.match(css,/prefers-reduced-motion/);
});
