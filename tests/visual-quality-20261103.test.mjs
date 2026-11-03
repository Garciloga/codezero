import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const css = read("app/visual-quality-20261103.css");

test("visual quality stylesheet is loaded after the approved layers", () => {
  const layout = read("app/layout.tsx");
  const fit = layout.indexOf('import "./mobile-typography-fit-20261102.css"');
  const vq = layout.indexOf('import "./visual-quality-20261103.css"');
  assert.ok(fit > 0 && vq > fit);
});

test("visual quality pass adds no animation or transition", () => {
  assert.doesNotMatch(css, /\b(animation|transition|@keyframes)\b\s*[:{]/);
});

test("outline buttons on dark closing panels inherit the panel text colour", () => {
  assert.match(css, /\.public-close :is\(\.btn, button\.btn\)\.secondary \{\s*color: inherit;/);
});

test("android section links keep a 44px hit area", () => {
  assert.match(css, /\.g26-mobile-section-title > a \{[^}]*min-height: 44px/);
});

test("inner public header stays on one row and leaves the home header alone", () => {
  assert.match(css, /\.public-header:not\(\.public-header--orbit-home\)[^{]*\.brand-logo \{\s*width: 185px;/);
});

test("shell does not duplicate the language selector on pages with PublicHeader", () => {
  const shell = read("app/components/vivo-shell.tsx");
  assert.match(shell, /!rendersPublicHeader\(path\) && <div className="vivo-toolbar">/);
  for (const p of ["/planes", "/soluciones", "/productos", "/garciloga-talent", "/faq", "/posiciones"]) {
    assert.ok(shell.includes(`"${p}"`), p);
  }
});

test("brand glyph uses React SVG attribute names", () => {
  assert.doesNotMatch(read("app/components/brand-mark.tsx"), /stop-color=/);
});
