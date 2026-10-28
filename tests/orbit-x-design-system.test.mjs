import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");

test("F1 semantic layer loads after historical visual styles", () => {
  const layout = read("app/layout.tsx");
  assert.match(layout, /import "\.\/orbit-x-design-system\.css";/);
  assert.ok(layout.indexOf("orbit-x-design-system.css") > layout.indexOf("sala-espera-menu-legibility-20261024.css"));
});

test("F1 inherits approved self-hosted Inter and Outfit without changing branding", () => {
  const layout = read("app/layout.tsx");
  const tokens = read("lib/vivo-design.ts");
  const css = read("app/orbit-x-design-system.css");
  assert.match(layout, /@fontsource\/inter/);
  assert.match(layout, /@fontsource\/outfit/);
  assert.match(tokens, /"--fuente-cuerpo"/);
  assert.match(tokens, /"--fuente-titulo"/);
  assert.match(css, /--ox-font-body:\s*var\(--fuente-cuerpo\)/);
  assert.match(css, /--ox-font-heading:\s*var\(--fuente-titulo\)/);
  assert.doesNotMatch(css, /\.vivo-logo|\.animated-brand|\.brand-logo/);
});

test("F1 card tokens consume existing theme colors, not duplicate fixed palettes", () => {
  const css = read("app/orbit-x-design-system.css");
  assert.match(css, /--ox-ink:\s*var\(--vivo-text\)/);
  assert.match(css, /--ox-ink-secondary:\s*var\(--vivo-muted\)/);
  assert.match(css, /--ox-surface:\s*var\(--vivo-surface\)/);
  assert.match(css, /--g26-card-border:\s*var\(--ox-line\)/);
  assert.match(css, /--g26-shadow:\s*var\(--ox-shadow-card\)/);
  assert.match(css, /\[data-appearance="dark"\]\s+\.vivo-content/);
  assert.doesNotMatch(css, /!important/);
});

test("F1 changes only authenticated application content surfaces", () => {
  const css = read("app/orbit-x-design-system.css");
  const rules = css.match(/(?:^|\n)\s*html\[data-design="vivo"\][^{]*\{/g) ?? [];
  assert.ok(rules.length >= 7);
  for (const rule of rules) assert.match(rule, /\.vivo-content/);
  assert.doesNotMatch(css, /\.public-site|\.vivo-sidebar|@import/);
});

test("F1 has reduced-motion and high-contrast handling", () => {
  const css = read("app/orbit-x-design-system.css");
  assert.match(css, /prefers-reduced-motion:\s*no-preference/);
  assert.match(css, /prefers-reduced-motion:\s*reduce/);
  assert.match(css, /transition:\s*none/);
  assert.match(css, /forced-colors:\s*active/);
  assert.match(css, /CanvasText/);
});
