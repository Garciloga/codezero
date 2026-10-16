#!/usr/bin/env node
// Optional, read-only visual QA. Run only on localhost or an authorized preview.
import assert from "node:assert/strict";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const raw = process.env.GARCILOGA_PREVIEW_BASE_URL;
if (!raw) throw new Error("Set GARCILOGA_PREVIEW_BASE_URL to a local or authorized preview.");
const url = new URL(raw);
const local = ["localhost", "127.0.0.1", "::1"].includes(url.hostname);
const explicitRemotePermission = process.env.GARCILOGA_ALLOW_EXTERNAL_QA === "1";
if (!local && !(explicitRemotePermission && url.protocol === "https:"))
  throw new Error("Remote previews require HTTPS and GARCILOGA_ALLOW_EXTERNAL_QA=1.");

let playwright;
try { const loaded = await import("playwright"); playwright = loaded.default ?? loaded; }
catch { throw new Error("Install Playwright temporarily in the independent worktree."); }

const urls = ["/garciloga", "/garciloga/modulos",
  "/garciloga/modulos/personas", "/garciloga/modulos/relaciones",
  "/garciloga/modulos/formacion", "/garciloga/modulos/soporte",
  "/garciloga/recorrido", "/garciloga/demo", "/garciloga/preguntas",
  "/garciloga/planes", "/garciloga/contacto"];
const widths = [320, 375, 768, 1024, 1440];
const directory = await mkdtemp(join(tmpdir(), "garciloga-public-qa-"));
const report = { origin: url.origin, visited: [], errors: [], screenshots: directory };

for (const engine of ["chromium", "firefox", "webkit"]) {
  const browser = await playwright[engine].launch({ headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 375, height: 850 },
      reducedMotion: "reduce", locale: "es-MX" });
    // Block *every* HTTP mutation, even if a shared layout later adds analytics.
    // Intercept before the first navigation; never allow requests to update test data.
    await page.route("**/*", async route => {
      const method = route.request().method();
      if (!["GET", "HEAD", "OPTIONS"].includes(method)) {
        await route.abort("blockedbyclient");
        return;
      }
      await route.continue();
    });
    for (const width of widths) {
      await page.setViewportSize({ width, height: 850 });
      for (const path of urls) {
        try {
          const response = await page.goto(url.origin + path, { waitUntil: "domcontentloaded" });
          assert.ok(response?.ok(), "HTTP not successful");
          await page.locator("main h1").first().waitFor();
          assert.equal(await page.locator("main h1").count(), 1, "Expected one page heading");
          // Marketing preview pages must remain unindexed until expressly released.
          if (process.env.GARCILOGA_EXPECT_INDEXABLE !== "1") {
            const robots = await page.locator('meta[name="robots"]').first().getAttribute("content");
            assert.match(robots ?? "", /noindex/i, "Unexpected indexable preview");
          }
          const overflow = await page.evaluate(() =>
            document.documentElement.scrollWidth - document.documentElement.clientWidth);
          assert.ok(overflow <= 1, "Horizontal overflow: " + overflow + "px");
          if (width === 375 || width === 1440) {
            await page.screenshot({
              path: join(directory, engine + "-" + width + path.replaceAll("/", "_") + ".png"),
              animations: "disabled", fullPage: true
            });
          }
          report.visited.push({ engine, width, path });
        } catch (error) { report.errors.push({ engine, width, path, error: String(error) }); }
      }
    }
    try {
      await page.setViewportSize({ width: 375, height: 850 });
      await page.goto(url.origin + "/garciloga/recorrido");
      await page.getByRole("button", { name: "Siguiente etapa" }).click();
      assert.ok(await page.getByRole("heading", { name: "Una cuenta abre una nueva oportunidad" }).isVisible());
      await page.getByRole("button", { name: "Próximo paso" }).click();
      assert.equal(await page.getByRole("button", { name: "Próximo paso" }).getAttribute("aria-pressed"), "true");
      await page.goto(url.origin + "/garciloga/recorrido?etapa=solucion");
      assert.ok(await page.getByRole("heading", { name: "Una incidencia requiere atención" }).isVisible());
      await page.goto(url.origin + "/garciloga/demo?area=soporte");
      assert.equal(await page.getByRole("tab", { name: "Soporte" }).getAttribute("aria-selected"), "true");
      await page.getByRole("tab", { name: "Personas" }).focus();
      await page.keyboard.press("End");
      assert.equal(await page.getByRole("tab", { name: "Soporte" }).getAttribute("aria-selected"), "true");
      assert.equal(await page.getByRole("tab", { name: "Soporte" }).getAttribute("aria-selected"), "true");
      await page.getByRole("button", { name: "Completado" }).click();
      assert.ok(await page.getByText(/Mostrando 1 de 3 actividades ficticias/).isVisible());
      await page.goto(url.origin + "/garciloga/preguntas");
      await page.locator("main summary").first().click();
      assert.ok(await page.getByText(/Puedes recorrer/).isVisible());
      await page.goto(url.origin + "/garciloga");
      await page.locator("summary").filter({ hasText: "Explorar secciones" }).click();
      assert.ok(await page.getByRole("link", { name: "Preguntas", exact: true }).last().isVisible());
      await page.keyboard.press("Escape");
      const menuOpen = await page.locator("details").filter({ hasText: "Explorar secciones" }).evaluate(details => details.open);
      assert.equal(menuOpen, false, "Mobile menu did not close on Escape");
    } catch (error) { report.errors.push({ engine, interaction: true, error: String(error) }); }
    await page.close();
  } finally { await browser.close(); }
}

await writeFile(join(directory, "results.json"), JSON.stringify(report, null, 2));
console.log(JSON.stringify({ visited: report.visited.length, failures: report.errors, directory }, null, 2));
if (report.errors.length) process.exitCode = 1;
