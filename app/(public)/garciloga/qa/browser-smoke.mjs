#!/usr/bin/env node
// Optional, read-only visual QA. Run only on localhost or an authorized preview.
import assert from "node:assert/strict";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { installLabVitalsObserver } from "./vitals.mjs";

const raw = process.env.GARCILOGA_PREVIEW_BASE_URL;
if (!raw) throw new Error("Set GARCILOGA_PREVIEW_BASE_URL to a local or authorized preview.");
const url = new URL(raw);
const local = ["localhost", "127.0.0.1", "::1"].includes(url.hostname);
const explicitRemotePermission = process.env.GARCILOGA_ALLOW_EXTERNAL_QA === "1";
const approvedHost = process.env.GARCILOGA_QA_APPROVED_HOST;
// Remote QA must target one exact pre-authorized host, never a free-form production URL.
const remoteAllowed = explicitRemotePermission && url.protocol === "https:" &&
  url.hostname.endsWith(".vercel.app") && approvedHost === url.hostname;
if (!local && !remoteAllowed) {
  throw new Error("Remote QA requires an exact approved *.vercel.app host over HTTPS.");
}

let playwright;
try { const loaded = await import("playwright"); playwright = loaded.default ?? loaded; }
catch { throw new Error("Install Playwright temporarily in the independent worktree."); }

// Optional accessibility audit; requires an explicitly installed tool in the QA checkout.
const auditAccessibility = process.env.GARCILOGA_RUN_AXE === "1";
const captureVitals = process.env.GARCILOGA_RUN_VITALS === "1";
let AxeBuilder;
if (auditAccessibility) {
  try {
    const loaded = await import("@axe-core/playwright");
    AxeBuilder = loaded.default ?? loaded;
  } catch {
    throw new Error("GARCILOGA_RUN_AXE=1 requires @axe-core/playwright in the QA worktree.");
  }
}

const urls = ["/garciloga", "/garciloga/modulos",
  "/garciloga/modulos/personas", "/garciloga/modulos/relaciones",
  "/garciloga/modulos/formacion", "/garciloga/modulos/soporte",
  "/garciloga/recorrido", "/garciloga/demo", "/garciloga/preguntas",
  "/garciloga/planes", "/garciloga/contacto"];
// Cover compact Android layouts, 360/390/412px handsets, tablets and desktop.
const widths = [320, 360, 375, 390, 412, 768, 1024, 1440];
const directory = await mkdtemp(join(tmpdir(), "garciloga-public-qa-"));
const report = { origin: url.origin, visited: [], errors: [], audits: [], screenshots: directory, vitals: [] };

// Error messages from a browser or application may contain credentials or URLs.
// Never persist the raw message, stack, URL query or user-defined error name.
function safeFailureCategory(error) {
  const name = error && typeof error === "object" ? error.name : undefined;
  if (name === "AssertionError") return "assertion";
  if (name === "TimeoutError") return "timeout";
  if (name === "TargetClosedError") return "browser-closed";
  return "unexpected";
}

for (const engine of ["chromium", "firefox", "webkit"]) {
  let browser;
  try { browser = await playwright[engine].launch({ headless: true }); }
  catch (error) {
    report.errors.push({ engine, phase: "launch", category: safeFailureCategory(error) });
    continue;
  }
  try {
    const page = await browser.newPage({ viewport: { width: 375, height: 850 },
      reducedMotion: "reduce", locale: "es-MX", serviceWorkers: "block" });
    if (captureVitals) await page.addInitScript(installLabVitalsObserver);
    let currentPath = "";
    const runtimeErrors = [];
    page.on("pageerror", error => runtimeErrors.push({ path: currentPath, category: safeFailureCategory(error) }));
    // React hydration warnings often appear only as console errors, not pageerror.
    // Store categories, not full messages, URLs, request bodies or user data.
    page.on("console", message => {
      if (message.type() !== "error") return;
      const description = message.text();
      report.errors.push({ engine, path: currentPath, phase: "console-error",
        category: /hydration|hydrat|did not match|server rendered html/i.test(description)
          ? "hydration" : "other" });
    });
    page.on("response", response => {
      const type = response.request().resourceType();
      if (!["script", "stylesheet", "font"].includes(type) || response.status() < 400) return;
      if (new URL(response.url()).origin !== url.origin) return;
      report.errors.push({ engine, path: currentPath, phase: "asset-http",
        resourceType: type, status: response.status() });
    });
    // Block *every* HTTP mutation, even if a shared layout later adds analytics.
    // Intercept before the first navigation; never allow requests to update test data.
    await page.route("**/*", async route => {
      const request = route.request();
      const method = request.method();
      if (!["GET", "HEAD", "OPTIONS"].includes(method)) {
        // A read-only test must fail if any page tries to write, even when
        // the attempted request was successfully aborted by our interceptor.
        report.errors.push({ engine, path: currentPath, phase: "blocked-http-write", method });
        await route.abort("blockedbyclient");
        return;
      }
      const destination = new URL(request.url());
      if (destination.origin === url.origin &&
          (destination.pathname === "/api" || destination.pathname.startsWith("/api/"))) {
        // Do not allow potentially side-effecting application API GETs to run.
        // Do not persist the URL path; dynamic API paths can contain secrets.
        report.errors.push({ engine, path: currentPath, phase: "blocked-api-read" });
        await route.abort("blockedbyclient");
        return;
      }
      await route.continue();
    });
    for (const width of widths) {
      await page.setViewportSize({ width, height: 850 });
      for (const path of urls) {
        try {
          currentPath = path;
          const response = await page.goto(url.origin + path, { waitUntil: "domcontentloaded" });
          assert.ok(response?.ok(), "HTTP not successful");
          await page.locator("main h1").first().waitFor();
          assert.equal(await page.locator("main h1").count(), 1, "Expected one page heading");
          // Fictitious demos must NEVER be indexed, even in a later approved release.
          const robots = await page.locator('meta[name="robots"]').first().getAttribute("content");
          const indexableRelease = process.env.GARCILOGA_EXPECT_INDEXABLE === "1";
          if (path === "/garciloga/demo" || !indexableRelease) {
            assert.match(robots ?? "", /noindex/i, "Unexpected indexable preview");
          } else {
            assert.doesNotMatch(robots ?? "", /noindex/i, "Expected authorized indexable metadata");
          }
          const overflow = await page.evaluate(() =>
            document.documentElement.scrollWidth - document.documentElement.clientWidth);
          assert.ok(overflow <= 1, "Horizontal overflow: " + overflow + "px");
          if (captureVitals && engine === "chromium" && width === 375) {
            // These are lab samples, NOT field Core Web Vitals or real-user INP.
            await page.waitForTimeout(350);
            const sample = await page.evaluate(() => {
              const m = window.__garcilogaLabVitals;
              return m ? { lcpMs: m.lcpMs, cls: m.cls, maxEventDurationMs: m.maxEventDurationMs,
                supported: m.supported } : null;
            });
            report.vitals.push({ engine, width, path, sample, type: "lab",
              inpFieldData: "not-measured" });
          }
          if (auditAccessibility && engine === "chromium" && width === 375) {
            const audit = await new AxeBuilder({ page })
              .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
            const violations = audit.violations.map(violation => ({
              rule: violation.id, impact: violation.impact ?? "unknown",
              affectedNodes: violation.nodes.length
            }));
            report.audits.push({ engine, width, path, passedRules: audit.passes.length, violations });
            // A and AA rule violations are actionable regardless of severity.
            // Do not silently treat low-impact WCAG findings as a passing audit.
            for (const violation of violations) {
              report.errors.push({ engine, width, path, phase: "accessibility", ...violation });
            }
          }
          if (width === 375 || width === 1440) {
            await page.screenshot({
              path: join(directory, engine + "-" + width + path.replaceAll("/", "_") + ".png"),
              animations: "disabled", fullPage: true
            });
          }
          report.visited.push({ engine, width, path });
        } catch (error) { report.errors.push({ engine, width, path, phase: "route-check", category: safeFailureCategory(error) }); }
      }
    }
    try {
      currentPath = "/garciloga/recorrido";
      await page.setViewportSize({ width: 375, height: 850 });
      await page.goto(url.origin + "/garciloga/recorrido");
      await page.getByRole("button", { name: "Siguiente etapa" }).click();
      assert.ok(await page.getByRole("heading", { name: "Una cuenta abre una nueva oportunidad" }).isVisible());
      assert.equal(new URL(page.url()).searchParams.get("etapa"), "cliente");
      await page.getByRole("button", { name: "Próximo paso" }).click();
      assert.equal(await page.getByRole("button", { name: "Próximo paso" }).getAttribute("aria-pressed"), "true");
      currentPath = "/garciloga/recorrido?etapa=solucion";
      await page.goto(url.origin + currentPath);
      assert.ok(await page.getByRole("heading", { name: "Una incidencia requiere atención" }).isVisible());
      const stageButtons = page.locator('ol[aria-label="Etapas del recorrido"] button');
      await stageButtons.last().focus();
      await page.keyboard.press("Home");
      assert.equal(new URL(page.url()).searchParams.get("etapa"), "equipo");
      assert.ok(await stageButtons.first().evaluate(el => el === document.activeElement));
      await page.keyboard.press("ArrowLeft");
      assert.equal(new URL(page.url()).searchParams.get("etapa"), "solucion");
      await page.goBack();
      assert.equal(new URL(page.url()).searchParams.get("etapa"), "equipo");
      assert.ok(await page.getByRole("heading", { name: "Un nuevo proyecto necesita un equipo" }).isVisible());
      await page.goForward();
      assert.equal(new URL(page.url()).searchParams.get("etapa"), "solucion");
      assert.ok(await page.getByRole("heading", { name: "Una incidencia requiere atención" }).isVisible());
      currentPath = "/garciloga/demo?area=soporte";
      await page.goto(url.origin + currentPath);
      assert.equal(await page.getByRole("tab", { name: "Soporte" }).getAttribute("aria-selected"), "true");
      await page.getByRole("tab", { name: "Personas" }).click();
      assert.equal(new URL(page.url()).searchParams.get("area"), "personas");
      await page.goBack();
      assert.equal(new URL(page.url()).searchParams.get("area"), "soporte");
      assert.equal(await page.getByRole("tab", { name: "Soporte" }).getAttribute("aria-selected"), "true");
      await page.goForward();
      assert.equal(new URL(page.url()).searchParams.get("area"), "personas");
      assert.equal(await page.getByRole("tab", { name: "Personas" }).getAttribute("aria-selected"), "true");
      await page.getByRole("tab", { name: "Personas" }).focus();
      await page.keyboard.press("End");
      assert.equal(await page.getByRole("tab", { name: "Soporte" }).getAttribute("aria-selected"), "true");
      await page.getByRole("button", { name: "Completado" }).click();
      assert.ok(await page.getByText(/Mostrando 1 de 3 actividades ficticias/).isVisible());
      const decisions = page.locator('input[type="radio"]');
      await decisions.first().check();
      await page.getByRole("button", { name: "Revisar decisión" }).click();
      assert.ok(await page.getByText("Hay una opción más adecuada.", { exact: false }).isVisible());
      await decisions.nth(1).check();
      assert.equal(await page.getByText("Hay una opción más adecuada.", { exact: false }).count(), 0,
        "Changing the answer must reset the previous feedback");
      await page.getByRole("button", { name: "Revisar decisión" }).click();
      assert.ok(await page.getByText("Buena decisión.", { exact: false }).isVisible());

      // Untrusted search params and hash fragments cannot travel into a new view.
      currentPath = "/garciloga/demo?area=soporte&external=example#old-fragment";
      await page.goto(url.origin + currentPath);
      await page.getByRole("tab", { name: "Personas" }).click();
      const cleaned = new URL(page.url());
      assert.equal(cleaned.search, "?area=personas");
      assert.equal(cleaned.hash, "");
      await page.getByRole("tab", { name: "Soporte" }).click();

      // Verify the share link contains only the selected fictitious module.
      await page.evaluate(() => {
        Object.defineProperty(navigator, "clipboard", { configurable: true,
          value: { writeText: async value => { window.__copiedDemoPreview = value; } } });
      });
      await page.getByRole("button", { name: "Copiar enlace de esta vista" }).click();
      const sharedLink = url.origin + "/garciloga/demo?area=soporte";
      assert.equal(await page.evaluate(() => window.__copiedDemoPreview), sharedLink);
      await page.getByText("Enlace copiado.", { exact: true }).waitFor();

      // Browsers without clipboard permission must expose a manually selectable URL.
      await page.evaluate(() => {
        Object.defineProperty(navigator, "clipboard", { configurable: true,
          value: { writeText: async () => { throw new Error("Denied in QA"); } } });
      });
      await page.getByRole("button", { name: "Copiar enlace de esta vista" }).click();
      assert.equal(await page.getByRole("textbox", { name: "Enlace de ejemplo para copiar" }).inputValue(), sharedLink);
      currentPath = "/garciloga/preguntas";
      await page.goto(url.origin + currentPath);
      await page.locator("main summary").first().click();
      assert.ok(await page.getByText(/Puedes recorrer/).isVisible());
      currentPath = "/garciloga";
      await page.goto(url.origin + currentPath);
      const skipLink = page.getByRole("link", { name: "Saltar al contenido de Garciloga" });
      await skipLink.focus();
      await page.keyboard.press("Enter");
      assert.equal(new URL(page.url()).hash, "#garciloga-public-content");
      assert.equal(await page.evaluate(() => document.activeElement?.id), "garciloga-public-content");
      await page.locator("summary").filter({ hasText: "Explorar secciones" }).click();
      assert.ok(await page.getByRole("link", { name: "Preguntas", exact: true }).last().isVisible());
      await page.keyboard.press("Escape");
      const menuOpen = await page.locator("details").filter({ hasText: "Explorar secciones" }).evaluate(details => details.open);
      assert.equal(menuOpen, false, "Mobile menu did not close on Escape");
    } catch (error) { report.errors.push({ engine, interaction: true, phase: "interaction-check", category: safeFailureCategory(error) }); }
    // Report every uncaught exception exactly once, including the
    // interaction phase; never duplicate it as a route-level failure.
    if (runtimeErrors.length) {
      report.errors.push(...runtimeErrors.map(error => ({ engine, phase: "javascript", ...error })));
    }
    await page.close();
  } catch (error) {
    // Context creation, init-script, routing or teardown errors must not
    // prevent results.json from being written for the remaining browsers.
    report.errors.push({ engine, phase: "browser-context", category: safeFailureCategory(error) });
  } finally {
    try { await browser.close(); }
    catch (error) {
      report.errors.push({ engine, phase: "browser-close", category: safeFailureCategory(error) });
    }
  }
}

await writeFile(join(directory, "results.json"), JSON.stringify(report, null, 2));
console.log(JSON.stringify({ visited: report.visited.length, failures: report.errors, directory }, null, 2));
if (report.errors.length) process.exitCode = 1;
