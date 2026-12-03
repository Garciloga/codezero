// Isolated real React UI + real HTTP handler, with a fixture repository (not Supabase Auth).
// npm install --prefix /tmp/talent-browser-tools --ignore-scripts esbuild@0.25.12
// TALENT_ESBUILD_PATH=/tmp/talent-browser-tools/node_modules/esbuild/lib/main.js node --experimental-strip-types scripts/talent-09/browser-check.mjs
import { createServer } from "node:http";
import { mkdir, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";
import { chromium } from "@playwright/test";
import { intelligenceHandler } from "../../lib/talent/intelligence/http.ts";
const { build } = await import(pathToFileURL(process.env.TALENT_ESBUILD_PATH));
const artifacts = "docs/talent/evidence/talent-09";
await mkdir(artifacts, { recursive: true });
const bundle = await build({
  stdin: {
    contents:
      "import React from 'react';import './app/ui/ui.css';import {createRoot} from 'react-dom/client';import Page from './app/talent/inteligencia/page';createRoot(document.getElementById('root')).render(React.createElement(Page));",
    resolveDir: process.cwd(),
    loader: "tsx",
  },
  bundle: true,
  write: false,
  outfile: "/tmp/talent-ui.js",
  jsx: "automatic",
  define: { "process.env": '{"NODE_ENV":"production"}', "process.browser": "true" },
});
const js = bundle.outputFiles.find((f) => f.path.endsWith(".js")).text,
  css = bundle.outputFiles.find((f) => f.path.endsWith(".css")).text;
const org = "11111111-1111-4111-8111-111111111111",
  client = "22222222-2222-4222-8222-222222222222",
  id = "33333333-3333-4333-8333-333333333333";
const saved = new Map();
let audits = 0;
const handler = intelligenceHandler({
  authorize: async (o) => {
    if (o !== org) throw Error("TALENT_FORBIDDEN");
  },
  client: async (s) => s.clientId === client,
  recruiting: async () => ({ vacancies: [], applications: [], events: [] }),
  history: async () =>
    [...saved.values()].map(({ id, created_at, engine_version }) => ({
      id,
      created_at,
      engine_version,
    })),
  find: async (s, id) => saved.get(id),
  save: async (s, snapshot, scenario) => {
    saved.set(id, {
      id,
      snapshot,
      scenario,
      engine_version: "talent.intelligence.v1",
      created_at: new Date().toISOString(),
    });
    return id;
  },
  auditExport: async () => {
    audits++;
  },
});
const server = createServer(async (req, res) => {
  if (req.url.startsWith("/api/")) {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const response = await handler(
      new Request(`http://${req.headers.host}${req.url}`, {
        method: req.method,
        headers: req.headers,
        ...(req.method === "POST" ? { body: Buffer.concat(chunks) } : {}),
      }),
    );
    res.writeHead(response.status, Object.fromEntries(response.headers));
    res.end(Buffer.from(await response.arrayBuffer()));
    return;
  }
  if (req.url === "/ui.js") {
    res.setHeader("Content-Type", "text/javascript");
    res.end(js);
    return;
  }
  res.setHeader("Content-Type", "text/html");
  res.end(
    `<!doctype html><html lang="es"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;background:#10182a}${css}</style><div id="root"></div><script src="/ui.js"></script></html>`,
  );
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH ?? chromium.executablePath(),
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage({ viewport: { width: 390, height: 844 } }),
  errors = [];
page.on("pageerror", (e) => errors.push(e.message));
const source = {
  reference: "QA sintética autorizada",
  observedAt: "2026-01-01",
  limitations: "Fixture de prueba; no representa una empresa real.",
};
const cell = (key, headcount, demand) => ({
  key,
  department: key,
  position: "customer_success",
  headcount,
  demand,
  capacityPerPerson: 100,
  skills: { planning: { level: 2, expected: 3, evidenceCount: 3, weight: 1 } },
  costs: {
    monthlySalaryCents: 100000,
    hireCents: 10000,
    trainCents: 5000,
    automateCents: 10000,
    currency: "MXN",
  },
  available: 2,
  trainable: Math.min(2, headcount),
  trainingMonths: 3,
});
const plan = {
  name: "QA",
  months: 12,
  demandMultiplier: 1,
  changes: [],
  transfers: [],
};
try {
  await page.goto(`http://127.0.0.1:${server.address().port}`);
  await page.getByLabel("Organización (UUID)").fill(org);
  await page.getByLabel("Cliente CRM (UUID)").fill(client);
  await page
    .getByRole("button", { name: "Consultar dashboard e historial" })
    .click();
  await page
    .getByRole("status")
    .filter({ hasText: "Consulta completada" })
    .waitFor();
  await page
    .getByLabel("Fuente empresarial verificable")
    .fill(source.reference);
  // React Aria exposes date segments, not a native input[type=date].
  const [year,month,day]=source.observedAt.split("-");
  for (const [part,value] of [["año",year],["mes",month],["día",day]]) {
    const segment=page.getByRole("spinbutton",{name:new RegExp("^"+part+", Fecha de observación$")});
    await segment.focus();
    for (const digit of value) await segment.press(digit);
  }
  for (const [part,value] of [["año",year],["mes",month],["día",day]]) {
    const segment=page.getByRole("spinbutton",{name:new RegExp("^"+part+", Fecha de observación$")});
    assert.equal(Number(await segment.getAttribute("aria-valuenow")),Number(value));
  }
  await page.getByLabel("Limitaciones de los datos").fill(source.limitations);
  await page
    .getByText("Importar estructura, competencias y costos agregados", {
      exact: true,
    })
    .click();
  await page
    .getByLabel("Estructura empresarial", { exact: true })
    .fill(JSON.stringify([cell("success", 4, 400)]));
  await page
    .getByRole("button", { name: "Duplicar clientes", exact: true })
    .click();
  await page.getByLabel("Confirmo autorización").check();
  await page
    .getByRole("button", { name: "Simular escenario", exact: true })
    .click();
  await page.getByText(/Necesidad adicional: 4 personas/).waitFor();
  await page
    .getByRole("button", { name: "Simular y guardar en historial" })
    .click();
  await page
    .getByRole("button", { name: "Revisar escenario", exact: true })
    .waitFor();
  assert.equal(saved.size, 1);
  await page
    .getByRole("button", { name: "Revisar escenario", exact: true })
    .click();
  await page
    .getByRole("status")
    .filter({ hasText: "Consulta completada" })
    .waitFor();
  await page.getByLabel("Autorizo exportar").check();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Exportar JSON" }).click();
  await download;
  assert.equal(audits, 1);
  await page
    .getByText("Movimientos, promociones, pérdidas y automatización", {
      exact: true,
    })
    .click();
  await page
    .getByLabel("Supuestos del escenario")
    .fill(
      JSON.stringify({
        ...plan,
        name: "Pérdida clave",
        changes: [
          {
            cell: "success",
            hires: 0,
            losses: 1,
            trained: 0,
            automatedCapacity: 0,
          },
        ],
      }),
    );
  await page
    .getByRole("button", { name: "Simular escenario", exact: true })
    .click();
  await page.getByText(/Necesidad adicional: 1 personas/).waitFor();
  await page
    .getByLabel("Estructura empresarial", { exact: true })
    .fill(JSON.stringify([cell("success", 4, 400), cell("support", 6, 500)]));
  await page
    .getByLabel("Supuestos del escenario")
    .fill(
      JSON.stringify({
        ...plan,
        name: "Promoción",
        transfers: [
          { from: "support", to: "success", count: 2, kind: "promotion" },
        ],
      }),
    );
  await page
    .getByRole("button", { name: "Simular escenario", exact: true })
    .click();
  await page.getByText(/Necesidad adicional: 1 personas/).waitFor();
  await page.getByText("support · Customer Success", { exact: true }).waitFor();
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth,
      ),
      false,
      `overflow ${width}`,
    );
    await page.screenshot({
      path: `${artifacts}/workforce-${width}.png`,
      fullPage: true,
    });
  }
  await page.getByLabel("Cliente CRM (UUID)").fill(id);
  assert.equal(await page.getByText("Promoción", { exact: true }).count(), 0);
  assert.equal(
    await page.getByLabel("Confirmo autorización").isChecked(),
    false,
  );
  assert.equal(
    await page
      .getByRole("button", { name: "Revisar escenario", exact: true })
      .count(),
    0,
  );
  assert.deepEqual(errors, []);
  const result = {
    passed: true,
    scenarios: 3,
    widths: [320, 390, 768, 1440],
    exportAudits: audits,
    consoleErrors: errors,
    limitations:
      "Real React + real HTTP handler; repository/auth are fixtures. PostgreSQL is tested separately.",
  };
  await writeFile(
    `${artifacts}/browser.json`,
    JSON.stringify(result, null, 2) + "\n",
  );
  console.log(result);
} catch (error) {
  await page.screenshot({
    path: "/tmp/talent-browser-failure.png",
    fullPage: true,
  });
  console.log(await page.locator("label").allTextContents());
  console.log(errors);
  throw error;
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
