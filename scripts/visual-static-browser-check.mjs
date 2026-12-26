import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { readFile } from "node:fs/promises";
import { chromium } from "../sandbox-runtime/node_modules/playwright/index.mjs";

// Solo sirve cinco archivos de demostración. No se ejecuta Next.js ni un backend.
const files = new Map([
  ["/recorrido/index.html", ["../public/recorrido/index.html", "text/html"]],
  ["/recorrido/app.mjs", ["../public/recorrido/app.mjs", "text/javascript"]],
  ["/recorrido/model.mjs", ["../public/recorrido/model.mjs", "text/javascript"]],
  ["/recorrido/styles.css", ["../public/recorrido/styles.css", "text/css"]],
  ["/experience-center/index.html", ["../public/experience-center/index.html", "text/html"]],
]);
const server = createServer(async (req, res) => {
  const path = new URL(req.url || "/", "http://localhost").pathname;
  if (path === "/favicon.ico") { res.writeHead(204); res.end(); return; }
  const entry = files.get(path);
  if (!entry || req.method !== "GET") { res.writeHead(404); res.end(); return; }
  try {
    const bytes = await readFile(new URL(entry[0], import.meta.url));
    res.writeHead(200, {
      "Content-Type": entry[1] + "; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
      "Content-Security-Policy": "default-src 'self'; connect-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; form-action 'none'; object-src 'none'; base-uri 'none'",
    });
    res.end(bytes);
  } catch { res.writeHead(500); res.end(); }
});
let browser;
try {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const origin = "http://127.0.0.1:" + server.address().port;
  browser = await chromium.launch({
    headless: true,
    ...(process.env.CODEZERO_BROWSER_EXECUTABLE ? { executablePath: process.env.CODEZERO_BROWSER_EXECUTABLE } : {}),
    args: ["--no-sandbox", "--disable-dev-shm-usage"],
  });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const failures = [];
  // Block external / mutating requests before the browser sends them, even if
  // a future demo regression accidentally introduces an outbound integration.
  await page.route("**/*", async route => {
    const request = route.request();
    if (!request.url().startsWith(origin + "/") || request.method() !== "GET") {
      failures.push("Blocked request: " + request.method() + " " + request.url());
      await route.abort();
      return;
    }
    await route.continue();
  });
  page.on("pageerror", e => failures.push("JavaScript: " + e.message));
  page.on("request", req => {
    if (!req.url().startsWith(origin + "/")) failures.push("External request: " + req.url());
  });
  page.on("response", res => {
    if (res.url().startsWith(origin + "/") && !res.ok()) failures.push("HTTP " + res.status() + ": " + res.url());
  });
  assert.equal((await page.goto(origin + "/recorrido/index.html"))?.status(), 200);
  await page.locator("#content h1").waitFor();
  assert.equal(await page.locator('meta[name="robots"]').getAttribute("content"), "noindex,nofollow");
  assert.equal(await page.locator("#tour-progress").innerText(), "Módulo 1 de 6");
  assert.equal(await page.locator("#tour-prev").isDisabled(), true);
  await page.locator("#tour-next").click();
  assert.equal(new URL(page.url()).hash, "#academia");
  assert.equal(await page.locator("#tour-progress").innerText(), "Módulo 2 de 6");
  await page.locator("#tour-prev").click();
  assert.equal(new URL(page.url()).hash, "#inicio");
  for (const tab of ["inicio","academia","equipos","crm","finanzas","soporte"]) {
    await page.locator('.nav-item[data-route="' + tab + '"]').click();
    assert.equal(new URL(page.url()).hash, "#" + tab);
  }
  console.log("PASS six browser routes");
  // The #content skip-link must preserve the selected module instead of
  // treating an accessibility anchor as an unknown route and resetting home.
  assert.equal(await page.locator("#tour-progress").innerText(), "Módulo 6 de 6");
  await page.locator(".skip-to-tour").focus();
  await page.keyboard.press("Enter");
  assert.equal(new URL(page.url()).hash, "#content");
  assert.equal(await page.locator("#tour-progress").innerText(), "Módulo 6 de 6");
  await page.locator('.nav-item[data-route="equipos"]').click();
  await page.locator("#invite-name").fill("Persona Browser");
  await page.locator("#invite-team").selectOption("Comercial");
  await page.locator('#invite-form button[type="submit"]').click();
  assert.match(await page.locator("#content").innerText(), /Persona Browser/);
  await page.locator("#roster-file").setInputFiles({
    name: "empleados-ficticios.csv", mimeType: "text/csv",
    buffer: Buffer.from("nombre,equipo\nDemo CSV,Operaciones\n"),
  });
  await page.waitForFunction(() => document.querySelector("#flash")?.textContent?.includes("personas ficticias añadidas"));
  assert.match(await page.locator("#content").innerText(), /Demo CSV/);
  await page.locator('button[data-action="send-invites"]').click();
  assert.match(await page.locator("#flash").innerText(), /No se envió ningún correo/);
  console.log("PASS fictional CSV and invitations");
  await page.locator("#role-switch").selectOption("Líder");
  await page.locator('.nav-item[data-route="equipos"]').click();
  const leaderRoster = await page.locator("#content").innerText();
  assert.match(leaderRoster, /Ana Torres/);
  assert.doesNotMatch(leaderRoster, /Mar Vega|Persona Browser|Demo CSV/);
  assert.equal(await page.locator("#roster-file").isDisabled(), true);
  await page.locator('.nav-item[data-route="finanzas"]').click();
  assert.match(await page.locator("#content").innerText(), /solo para tu equipo de Customer Success/);
  await page.locator("#role-switch").selectOption("Colaborador");
  await page.locator('.nav-item[data-route="finanzas"]').click();
  assert.match(await page.locator("#content").innerText(), /Vista no disponible para colaboradores/);
  assert.doesNotMatch(await page.locator("#content").innerText(), /Total hipotético/);
  console.log("PASS role scope and hidden financial data");
  for (const width of [320, 360, 390, 412]) {
    await page.setViewportSize({ width, height: 844 });
    await page.locator(".demo-back-mobile").waitFor({ state: "visible" });
    const snapshot = await page.evaluate(() => ({
      viewport: document.documentElement.clientWidth,
      scroll: document.documentElement.scrollWidth,
      steps: [...document.querySelectorAll(".nav-item")].map(node => {
        const rect = node.getBoundingClientRect();
        return { visible: rect.width > 0, height: rect.height };
      }),
    }));
    assert.equal(snapshot.scroll <= snapshot.viewport, true, "sin overflow horizontal a " + width + "px");
    assert.equal(snapshot.steps.length, 6, "seis rutas accesibles a " + width + "px");
    assert.ok(snapshot.steps.every(step => step.visible && step.height >= 44), "botones táctiles >=44px a " + width + "px");
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator(".demo-back-mobile").click();
  await page.waitForURL("**/experience-center/index.html");
  await page.locator('[data-tab="sim"]').click();
  assert.equal(new URL(page.url()).hash, "#sim");
  console.log("PASS mobile layout, backlink and Experience Center tab");
  assert.deepEqual(failures, []);
  console.log("PASS no JS errors or external requests");
} finally {
  await browser?.close();
  await new Promise(resolve => server.close(resolve));
}
