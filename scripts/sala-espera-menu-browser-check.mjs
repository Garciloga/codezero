import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium } from "../sandbox-runtime/node_modules/playwright/index.mjs";

/*
 * Browser fixture contract for the authenticated navigation shell.
 * No real user, Supabase, Stripe, cookies, API requests or deployments.
 * This does NOT replace authenticated end-to-end QA in the real Next app.
 *
 * Setup: npm run test:visual:browser:setup
 * Run:   node scripts/sala-espera-menu-browser-check.mjs
 */
const styles = (await Promise.all([
  "../app/vivo.css",
  "../app/f6-mobile-shell-20261022.css",
  "../app/desktop-readability-fix-20261024.css",
  "../app/sala-espera-menu-legibility-20261024.css",
].map(path => readFile(new URL(path, import.meta.url), "utf8")))).join("\n\n");

const links = [
  "Inicio", "Practicar", "Mi pasaporte", "Mi ruta", "Mis tareas", "Mis competencias",
  "Mapa de carrera", "Formación por puesto", "Revisar proyectos", "Cursos publicados",
  "Talleres guiados", "Mis certificados", "Comunidad", "Mentorías",
  "Personas", "Organigrama", "Avance", "Puestos y permisos", "Datos y continuidad",
  "Historial de cambios", "Centro de soporte", "Novedades", "Recursos", "Ajustes",
];
const safeLinks = links.map((label, index) =>
  `<a title="${label}" href="#test-${index}" ${index === 0 ? 'aria-current="page"' : ""}><svg width="20" height="20" aria-hidden="true"></svg><span>${label}</span></a>`
).join("");
const html = `<!doctype html>
<html data-design="vivo" data-appearance="light" lang="es">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head>
<body><div class="vivo-shell" data-menu-density="expanded">
<aside class="vivo-sidebar">
  <a class="vivo-logo" href="#home">Garciloga</a>
  <div class="vivo-mobile-header-actions"></div>
  <details class="vivo-mobile-navigation" open>
    <summary aria-label="Menú de Garciloga">Menú</summary>
    <nav aria-label="Navegación de Garciloga">
      <details class="vivo-navigation-group" open><summary>YO APRENDO</summary>${safeLinks}</details>
      <details class="vivo-navigation-group" open><summary>AYUDA</summary><a title="Ayuda" href="#ayuda"><span>Ayuda</span></a></details>
    </nav>
  </details>
</aside>
<div class="vivo-content"><article class="gx-kpi"><p>Indicador visible</p></article></div>
</div></body>
</html>`;

let browser;
try {
  browser = await chromium.launch({
    headless: true,
    ...(process.env.CODEZERO_BROWSER_EXECUTABLE ? { executablePath: process.env.CODEZERO_BROWSER_EXECUTABLE } : {}),
    args: ["--no-sandbox", "--disable-dev-shm-usage"],
  });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.setContent(html);
  await page.addStyleTag({ content: `:root {
    --vivo-sidebar:#102b35;--vivo-sidebar-card:#1b4749;--vivo-sidebar-text:#fff;
    --vivo-primary:#09634d;--vivo-bg:#f3f6f4;--vivo-surface:#fff;
    --vivo-text:#102b35;--vivo-muted:#36534d;--fuente-cuerpo:Inter,system-ui,sans-serif;
    --gx-visible-height:100dvh;--vivo-accent:#b9ebd2;
  }` });
  await page.addStyleTag({ content: styles });
  for (const width of [320, 360, 390, 412]) {
    await page.setViewportSize({ width, height: 844 });
    const result = await page.evaluate(() => {
      const nav = document.querySelector(".vivo-mobile-navigation > nav");
      const group = document.querySelector(".vivo-navigation-group > summary");
      const link = document.querySelector(".vivo-navigation-group a");
      const sidebar = document.querySelector(".vivo-sidebar");
      const bounds = nav.getBoundingClientRect();
      return {
        viewport: document.documentElement.clientWidth,
        scroll: document.documentElement.scrollWidth,
        panelWidth: bounds.width,
        summarySize: parseFloat(getComputedStyle(group).fontSize),
        linkSize: parseFloat(getComputedStyle(link).fontSize),
        linkHeight: link.getBoundingClientRect().height,
        zIndex: Number(getComputedStyle(sidebar).zIndex),
        overflowY: getComputedStyle(nav).overflowY,
      };
    });
    assert.ok(result.scroll <= result.viewport, `no overflow horizontal a ${width}px`);
    assert.ok(result.panelWidth <= width - 20, `panel móvil contenido a ${width}px`);
    assert.ok(result.summarySize >= 13, `encabezado legible a ${width}px`);
    assert.ok(result.linkSize >= 14, `enlace legible a ${width}px`);
    assert.ok(result.linkHeight >= 48, `área táctil de 48px a ${width}px`);
    assert.ok(result.zIndex >= 90, `menú por encima del dock a ${width}px`);
    assert.equal(result.overflowY, "auto");
    console.log(`PASS navegación móvil ${width}px`);
  }
  for (const width of [1280, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    await page.locator(".vivo-shell").evaluate(element => element.setAttribute("data-menu-density", "compact"));
    const rail = await page.evaluate(() => {
      const shell = document.querySelector(".vivo-shell");
      const label = document.querySelector(".vivo-navigation-group a span");
      const panel = document.querySelector(".vivo-sidebar");
      const columns = getComputedStyle(shell).gridTemplateColumns;
      return {
        columns,
        sidebarWidth: panel.getBoundingClientRect().width,
        labelDisplay: getComputedStyle(label).display,
        labelWidth: label.getBoundingClientRect().width,
        labelContent: label.textContent?.trim(),
      };
    });
    assert.ok(rail.sidebarWidth <= 78, `rail compacto de 76px a ${width}px`);
    assert.equal(rail.labelDisplay, "block");
    assert.ok(rail.labelWidth <= 2, `etiqueta invisible sin ser display:none a ${width}px`);
    assert.equal(rail.labelContent, "Inicio");
    console.log(`PASS rail accesible ${width}px`);
  }
  assert.deepEqual(errors, []);
  console.log("PASS verificación de fixture CSS (NO E2E autenticada)");
} finally {
  await browser?.close();
}
