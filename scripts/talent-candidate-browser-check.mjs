// Real React component, mocked HTTP transport. DB/RLS are certified separately.
import { build } from "esbuild";
import { chromium } from "@playwright/test";
import { createServer } from "node:http";
import { mkdtemp, readFile, writeFile, rm, mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import assert from "node:assert/strict";
import {
  org,
  portalFixture,
} from "../tests/fixtures/talent-candidate-portal.mjs";
const out = await mkdtemp(join(tmpdir(), "talent-candidate-ui-"));
let browser, server;
const evidence = resolve("reports/talent-candidate");
await mkdir(evidence, { recursive: true });
try {
  const fixture = portalFixture();
  fixture.interviews = [
    {
      id: "interview",
      application_id: "existing",
      kind: "technical",
      scheduled_at: "2026-12-01T15:00:00Z",
      duration_minutes: 45,
      status: "scheduled",
    },
  ];
  const entry = `import React from 'react';import {createRoot} from 'react-dom/client';import Portal from './app/talent/candidate/[organizationId]/portal.tsx';createRoot(document.getElementById('root')).render(<Portal organizationId=${JSON.stringify(org)} initial={${JSON.stringify(fixture)}}/>);`;
  await build({
    stdin: { contents: entry, resolveDir: process.cwd(), loader: "tsx" },
    bundle: true,
    outfile: join(out, "portal.js"),
    format: "esm",
    jsx: "automatic",
    loader: { ".css": "local-css" },
  });
  const html =
    '<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/portal.css"><style>body{margin:0;background:#071328}button,input,select,textarea{font-size:16px}</style><div id="root"></div><script type="module" src="/portal.js"></script></html>';
  server = createServer(async (req, res) => {
    try {
      const file =
        req.url === "/portal.js"
          ? "portal.js"
          : req.url === "/portal.css"
            ? "portal.css"
            : null;
      res.setHeader(
        "Content-Type",
        file?.endsWith(".js")
          ? "text/javascript"
          : file
            ? "text/css"
            : "text/html",
      );
      res.end(file ? await readFile(join(out, file)) : html);
    } catch {
      res.statusCode = 500;
      res.end();
    }
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const origin = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch({ headless: true, executablePath: process.env.CHROMIUM_PATH });
  const results = [];
  for (const width of [390, 1440]) {
    const context = await browser.newContext({
      viewport: { width, height: 900 },
      locale: "es-MX",
    });
    const page = await context.newPage();
    const data = structuredClone(fixture),
      writes = [],
      errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.route("**/api/talent/candidate/**", async (route) => {
      if (route.request().method() === "GET")
        return route.fulfill({ json: data });
      const body = route.request().postData() ?? "";
      writes.push(body);
      if (body.includes('name="operation"\r\n\r\napply'))
        data.applications = [
          {
            id: "app-qa",
            vacancy_id: data.vacancies[0].vacancy_id,
            stage: "sourced",
            created_at: "2026-11-03T10:00:00Z",
            updated_at: "2026-11-03T10:00:00Z",
          },
        ];
      if (body.includes('name="operation"\r\n\r\nconcierge'))
        return route.fulfill({
          json: {
            steps: ["Practica una respuesta STAR."],
            gaps: ["Python"],
            learning: [
              { skill: "Python", steps: ["Practica con datos ficticios."] },
            ],
            disclaimer: "Orientación sin garantía de empleo.",
          },
        });
      return route.fulfill({ json: { ok: true } });
    });
    await page.goto(origin);
    await page
      .getByRole("heading", { name: "Tu carrera, con dirección." })
      .waitFor();
    await page
      .getByRole("button", { name: "Oportunidades", exact: true })
      .click();
    await page.getByRole("button", { name: "Postularme", exact: true }).click();
    assert.equal(
      writes.length,
      0,
      "native consent validation prevents an unapproved application",
    );
    await page.getByRole("checkbox").nth(0).check();
    await page.getByRole("checkbox").nth(1).check();
    await page.getByRole("button", { name: "Postularme", exact: true }).click();
    await page.getByRole("button", { name: "Ya te postulaste" }).waitFor();
    assert.equal(writes.length, 1);
    assert.match(writes[0], /"processing":true/);
    assert.match(writes[0], /"sharing":true/);
    await page.screenshot({
      path: join(evidence, `opportunities-${width}.png`),
      fullPage: true,
    });
    await page
      .getByRole("button", { name: "Mis postulaciones", exact: true })
      .click();
    await page.getByText("Postulación recibida", { exact: true }).waitFor();
    await page
      .getByRole("button", { name: "Career Concierge", exact: true })
      .click();
    await page
      .getByLabel("Puesto de referencia")
      .selectOption(data.vacancies[0].vacancy_id);
    await page
      .getByRole("button", { name: "Preparar entrevista", exact: true })
      .click();
    await page.getByRole("heading", { name: "Tu guía de práctica" }).waitFor();
    await page.screenshot({
      path: join(evidence, `concierge-${width}.png`),
      fullPage: true,
    });
    for (const tab of [
      "Mi perfil",
      "Oportunidades",
      "Mis postulaciones",
      "Entrevistas y casos",
      "Documentos",
      "Career Concierge",
      "Comunicaciones",
      "Privacidad",
    ]) {
      await page.getByRole("button", { name: tab, exact: true }).click();
      assert.equal(
        await page.evaluate(
          () => document.documentElement.scrollWidth > innerWidth,
        ),
        false,
        `${tab} overflow at ${width}`,
      );
      const tiny = await page
        .locator("button:visible,input:visible,select:visible")
        .evaluateAll(
          (nodes) =>
            nodes.filter((n) => {
              const r = n.getBoundingClientRect();
              return n.type !== "checkbox" && r.height < 43;
            }).length,
        );
      assert.equal(tiny, 0, "44px interactive targets");
    }
    const forbidden = await page
      .getByText(/internal note|private recruiter score/i)
      .count();
    assert.equal(forbidden, 0);
    assert.deepEqual(errors, []);
    results.push({
      width,
      status: "PASS",
      flow: "explicit consent → application → status → concierge; all tabs no overflow; no browser errors",
      transport: "MOCKED, not full end-to-end",
    });
    await context.close();
  }
  await writeFile(
    join(evidence, "browser-results.json"),
    JSON.stringify(results, null, 2),
  );
  console.log(JSON.stringify(results, null, 2));
} finally {
  await browser?.close();
  if (server) await new Promise((r) => server.close(r));
  await rm(out, { recursive: true, force: true });
}
