/**
 * Orbit X F1: optional Chromium computed-style smoke check.
 * Run: node scripts/orbit-x-browser-focus-check.mjs
 * Needs local npm dev dependencies and Playwright Chromium installation.
 * No production, backend, network calls, or CI runner required.
 */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {chromium} from "@playwright/test";
import {loadExecutivePalette} from "./orbit-x-contrast-audit.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const palette = loadExecutivePalette(root);
const colors = palette.colors;
const lightFocus = palette.lightFocus, darkFocus = palette.darkFocus;
const orbitCss = readFileSync(new URL("../app/orbit-x-design-system.css", import.meta.url), "utf8");
const appearanceCss = readFileSync(new URL("../app/custom-appearance.css", import.meta.url), "utf8");
const fixtureCss = [
  ":root {--vivo-text:"+colors.textLight+";--vivo-muted:"+colors.mutedLight+
    ";--vivo-surface:"+colors.cardLight+";--vivo-focus:"+lightFocus+
    ";--fuente-cuerpo:Arial;--fuente-titulo:Arial;--radio-tarjeta:20px}",
  'html[data-appearance="dark"] {--vivo-text:'+colors.textDark+
    ";--vivo-muted:"+colors.mutedDark+";--vivo-surface:"+colors.cardDark+
    ";--vivo-focus:"+darkFocus+"}",
  ".vivo-content .card {display:inline-block;padding:16px;border:1px solid #eee;"+
    "background:var(--vivo-surface);color:var(--vivo-text)}",
].join("\n");
const html = [
  '<!doctype html><html data-design="vivo"><head><meta charset="utf-8"></head><body>',
  '<nav class="vivo-sidebar"><a id="sidebar" href="#sidebar">Sidebar</a></nav>',
  '<main class="vivo-content">',
  '<a id="card" class="card" href="#card">Card</a>',
  '<button id="button">Button</button><input id="field" aria-label="Field">',
  '<div id="tab" role="tab" tabindex="0">Tab</div>',
  '<div id="kpi" class="gx-kpi">KPI</div>',
  '<a id="link" href="#link">Link</a>',
  '</main><footer><button id="public">Outside workspace</button></footer>',
  '</body></html>',
].join("\n");

const browser = await chromium.launch({
  headless:true,
  ...(process.env.CODEZERO_BROWSER_EXECUTABLE
    ? {executablePath:process.env.CODEZERO_BROWSER_EXECUTABLE} : {}),
  args:["--no-sandbox","--disable-dev-shm-usage"],
});
let passed = 0;
try {
  for (const width of [375,1280]) {
    const page = await browser.newPage({viewport:{width,height:800}});
    try {
      // The fixture is self-contained and never requests user/project data.
      await page.route("**/*", route => route.abort());
      await page.setContent(html);
      await page.addStyleTag({content:fixtureCss+"\n"+appearanceCss+"\n"+orbitCss});
      const order = ["sidebar","card","button","field","tab","link","public"];
      for (const id of order) {
        await page.keyboard.press("Tab");
        const active = await page.evaluate(() => document.activeElement?.id);
        assert.equal(active,id,"Keyboard order at "+width+"px");
        const outline = await page.locator("#"+id).evaluate(
          el => getComputedStyle(el).outlineWidth);
        if (id==="sidebar" || id==="public")
          assert.notEqual(outline,"3px","Focus styling leaked outside workspace: "+id);
        else assert.equal(outline,"3px","Missing keyboard focus: "+id);
        passed++;
      }
      for (const [mode,color] of [["light",lightFocus],["dark",darkFocus]]) {
        await page.locator("html").evaluate((el,value) => {el.dataset.appearance=value},mode);
        await page.locator("#button").focus();
        const actual = await page.locator("#button").evaluate(
          el => getComputedStyle(el).outlineColor);
        const expected = await page.evaluate(value => {
          const el = document.createElement("span");
          el.style.color=value;document.body.append(el);
          const resolved=getComputedStyle(el).color;el.remove();return resolved;
        },color);
        assert.equal(actual,expected,"Focus theme "+mode+" at "+width+"px");
        passed++;
      }
      await page.emulateMedia({reducedMotion:"reduce"});
      await page.locator("#card").focus();
      assert.equal(await page.locator("#card").evaluate(
        el=>getComputedStyle(el).transitionDuration),"0s");
      assert.equal(await page.locator("#card").evaluate(
        el=>getComputedStyle(el).outlineWidth),"3px");
      passed+=2;
      // Simulate a stronger historical !important edge in a custom palette.
      // Before forced-colors it is retained; with forced-colors the system edge wins.
      await page.locator("html").evaluate(el=>{
        el.dataset.customPalette="true";
        el.style.setProperty("--borde","#c00");
      });
      await page.addStyleTag({content:
        'html[data-design="vivo"][data-custom-palette="true"] .card '+
        '{border:3px dashed var(--borde) !important}'});
      assert.equal(await page.locator("#card").evaluate(
        el=>getComputedStyle(el).borderTopWidth),"3px");
      passed++;
      await page.emulateMedia({forcedColors:"active"});
      assert.equal(await page.locator("#card").evaluate(
        el=>getComputedStyle(el).borderTopWidth),"1px");
      assert.equal(await page.locator("#card").evaluate(
        el=>getComputedStyle(el).borderTopStyle),"solid");
      passed+=2;
      await page.locator("#button").focus();
      assert.equal(await page.locator("#button").evaluate(
        el=>getComputedStyle(el).outlineWidth),"3px");
      assert.equal(await page.locator("#kpi").evaluate(
        el=>getComputedStyle(el).borderTopWidth),"1px");
      passed+=2;
    } finally {await page.close()}
  }
  console.log("Orbit X F1 Chromium: "+passed+"/"+passed+
    " PASS — isolated computed styles at 375px and 1280px");
} finally {await browser.close()}
