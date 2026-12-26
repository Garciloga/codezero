import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read = p => readFileSync(new URL("../"+p,import.meta.url),"utf8");
const shell = read("app/components/vivo-shell.tsx");
const layout = read("app/layout.tsx");
const globalCss = read("app/garciloga-global-aurora-20261029.css");
const originalCss = read("app/garciloga-proposal-f-brand.css");
test("authenticated shell keeps Garciloga brand on every subroute, not only Inicio",()=>{
  assert.match(shell, /<Link prefetch=\{false\} className="vivo-logo g-brand-interactive"/);
  assert.match(shell, /<AnimatedBrand\/>/);
  assert.doesNotMatch(shell, /<AnimatedBrand key=\{path\}\/>/, 'Avoid brand remounts during workspace navigation');
  assert.match(shell, /data-brand-aurora=\{path === "\/inicio" \? "inicio" : "global"\}/);
  assert.match(globalCss, /data-brand-aurora="global"\]::before/);
  assert.match(globalCss, /url\("\/brand-g\.svg"\)/);
  assert.match(globalCss, /pointer-events:\s*none/);
  assert.match(globalCss, /> \.page-motion/);
  assert.match(originalCss,/main\.wrap\.inicio-page::before/);
  assert.ok(layout.indexOf("garciloga-global-aurora-20261029.css") > layout.indexOf("garciloga-proposal-f-brand.css"));
});
test("desktop toolbar has only real actions and removes the duplicate workspace label",()=>{
  assert.doesNotMatch(shell,/ESPACIO DE TRABAJO/);
  assert.doesNotMatch(shell,/ox22-desktop-toolbar-label/);
  assert.match(shell, /aria-label=\{shell\("Herramientas de escritorio"\)\}/);
  assert.match(shell, /<NotificationBell userId=\{userId\}\/><LanguageSelector \/><Link className="ox22-desktop-account"/);
});
test("watermark honors light, dark, focus, mobile and high-contrast without blocking content",()=>{
  assert.match(globalCss,/data-appearance="dark"/);
  assert.match(globalCss,/@media \(max-width:900px\)/);
  assert.match(globalCss,/data-focus-mode="on"/);
  assert.match(globalCss,/prefers-contrast:more/);
  assert.match(globalCss,/forced-colors:active/);
  assert.match(globalCss,/@media \(forced-colors:active\), print/);
  assert.doesNotMatch(globalCss,/position:\s*fixed/);
});
