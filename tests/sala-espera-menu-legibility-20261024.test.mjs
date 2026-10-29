import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const css=readFileSync(new URL("../app/sala-espera-menu-legibility-20261024.css",import.meta.url),"utf8");
const layout=readFileSync(new URL("../app/layout.tsx",import.meta.url),"utf8");
const shell=readFileSync(new URL("../app/components/vivo-shell.tsx",import.meta.url),"utf8");
const orbitNavigation=readFileSync(new URL("../app/components/orbit-navigation.tsx",import.meta.url),"utf8");
const base=readFileSync(new URL("../app/desktop-readability-fix-20261024.css",import.meta.url),"utf8");

test("nueva capa se carga después del arreglo desktop y solo en shell autenticado",()=>{
  assert.ok(layout.indexOf('import "./desktop-readability-fix-20261024.css"')>=0);
  assert.ok(layout.indexOf('import "./sala-espera-menu-legibility-20261024.css"')>layout.indexOf('import "./desktop-readability-fix-20261024.css"'));
  assert.match(css,/html\[data-design="vivo"\] \.vivo-shell/);
  assert.doesNotMatch(css,/(?:\.public-header|\.public-nav|\.public-site)/);
});

test("rail compacto mantiene texto de enlaces en el árbol accesible",()=>{
  assert.match(base,/\[data-menu-density="compact"\] \.vivo-sidebar nav a > span/);
  assert.match(css,/\[data-menu-density="compact"\] \.vivo-sidebar nav a > span\s*\{[^}]*display: block;[^}]*clip-path: inset\(50%\)/s);
  assert.match(shell,/title=\{label\}/);
  assert.match(shell,/aria-current=\{active \? "page"/);
  // Orbit X moved the accessible group summary into its own component.
  assert.match(shell,/<OrbitModule/);
  assert.ok(orbitNavigation.includes('aria-label={group.title}'));
});

test("panel móvil desplegado gana prioridad sin afectar dock ni safe-areas",()=>{
  assert.match(css,/@media \(max-width: 900px\)/);
  assert.match(css,/:has\(\.vivo-mobile-navigation\[open\]\)/);
  assert.match(css,/\.vivo-mobile-navigation\[open\] > nav\s*\{[^}]*width: min\(380px, calc\(100vw - 24px\)\)/s);
  assert.match(css,/\.vivo-mobile-navigation\[open\] > nav\s*\{[^}]*overflow-x: hidden;[^}]*overflow-y: auto/s);
  assert.match(css,/\.vivo-navigation-group a\s*\{[^}]*min-height: 48px/s);
  assert.match(css,/\.vivo-navigation-group > summary\s*\{[^}]*min-height: 44px/s);
  assert.match(css,/prefers-reduced-motion: reduce/);
  assert.match(css,/forced-colors: active/);
  assert.doesNotMatch(css,/\.garciloga-mobile-tabs\s*\{/);
});

test("contraste ligero se limita a superficie conocida y respeta temas personalizados",()=>{
  assert.match(css,/data-appearance="light"/);
  assert.match(css,/:not\(\[data-custom-palette="true"\]\)/);
  assert.match(css,/\.gx-kpi p, \.inicio-kpi-note, \.gx-panel > p/);
  assert.match(css,/color: var\(--vivo-text\)/);
  assert.doesNotMatch(css,/:not\(\[data-appearance="dark"\]\)/);
});
