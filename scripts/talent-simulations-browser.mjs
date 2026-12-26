/** Browser → real route → real simulation/persistence adapter → real disposable foundation RLS.
 * Uses the repository's established standalone browser harness: verified identity and baseline are
 * synthetic. This does NOT certify live Supabase Auth cookies, production baseline or Next routing.
 */
import { readFile, writeFile, mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import ts from "typescript";
import webpackPackage from "next/dist/compiled/webpack/webpack.js";
import { chromium } from "playwright";
import { expect } from "@playwright/test";
import { simulationPostgres } from "../tests/helpers/talent-simulation-postgres.mjs";
import { CASES } from "../lib/talent/simulations/catalog.ts";
const root = resolve(import.meta.dirname, ".."),
  folder = await mkdtemp(join(tmpdir(), "talent06-browser-"));
const output = join(root, "docs/talent/simulations/evidence");
await mkdir(output, { recursive: true });
const pg = await simulationPostgres();
let browser;
const checks = [],
  errors = [];
process.env.TALENT_SIMULATIONS_ENABLED = "1";
process.env.TALENT_SIMULATIONS_EDITORIAL_APPROVED = "1";
process.env.TALENT_SIMULATIONS_SIGNING_SECRET =
  "disposable-fixture-signing-key-00000000";
const check = (condition, message) => {
  if (!condition) throw Error(message);
  checks.push(message);
};
const origin = "https://talent-simulation.example.test";
async function api(body) {
  return pg.handler.POST(
    new Request(origin + "/api/talent/simulations", {
      method: "POST",
      headers: { origin, "content-type": "application/json" },
      body: JSON.stringify({
        organizationId: pg.ORG_A,
        applicationId: pg.ids.appA,
        ...body,
      }),
    }),
  );
}
try {
  const studio = (await readFile("app/talent/simulaciones/studio.tsx", "utf8"))
    .replace(
      /import styles from ["']\.\/studio\.module\.css["'];/,
      "const styles = new Proxy({}, {get:(_,key)=>String(key)});",
    )
    .replace(/["']\.\.\/\.\.\/\.\.\/lib\/talent\/simulations\/rubric\.ts["']/, "'./rubric.cjs'");
  for (const [name, source] of [
    ["studio", studio],
    ["rubric", await readFile("lib/talent/simulations/rubric.ts", "utf8")],
  ])
    await writeFile(
      join(folder, name + ".cjs"),
      ts.transpileModule(source, {
        compilerOptions: {
          module: ts.ModuleKind.CommonJS,
          jsx: ts.JsxEmit.ReactJSX,
          target: ts.ScriptTarget.ES2022,
        },
      }).outputText,
    );
  const cases = Object.entries(CASES).map(([key, c]) => ({
    key,
    title: c.title,
  }));
  await writeFile(
    join(folder, "entry.cjs"),
    `const React=require('react');const {createRoot}=require('react-dom/client');const Studio=require('./studio.cjs').default;createRoot(document.getElementById('root')).render(React.createElement(Studio,{cases:${JSON.stringify(cases)}}));`,
  );
  await new Promise((ok, fail) =>
    webpackPackage.webpack(
      {
        mode: "production",
        target: "web",
        entry: join(folder, "entry.cjs"),
        output: { path: folder, filename: "bundle.js" },
        resolve: { modules: [join(root, "node_modules")] },
        optimization: { minimize: false },
      },
      (error, stats) =>
        error || stats?.hasErrors()
          ? fail(error ?? Error(stats.toString({ all: false, errors: true })))
          : ok(),
    ),
  );
  const bundle = await readFile(join(folder, "bundle.js"), "utf8"),
    css = await readFile("app/talent/simulaciones/studio.module.css", "utf8");
  check(
    !bundle.includes("Una cuenta de doce sedes") &&
      !bundle.includes("TALENT_SIMULATIONS_SIGNING_SECRET"),
    "bundle excludes future case content and server secret",
  );
  browser = await chromium.launch({ headless: true, executablePath: process.env.CHROMIUM_PATH });
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
  });
  await context.route(origin + "/**", async (route) => {
    const request = route.request(),
      url = new URL(request.url());
    if (url.pathname === "/api/talent/simulations") {
      const response = await pg.handler.POST(
        new Request(url, {
          method: request.method(),
          headers: await request.allHeaders(),
          body: request.postData(),
        }),
      );
      return route.fulfill({
        status: response.status,
        headers: Object.fromEntries(response.headers),
        body: await response.text(),
      });
    }
    if (url.pathname === "/bundle.js")
      return route.fulfill({
        contentType: "application/javascript; charset=utf-8",
        body: bundle,
      });
    return route.fulfill({
      contentType: "text/html; charset=utf-8",
      body: `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;background:#101c30;font:16px system-ui}${css}</style></head><body><div id="root"></div><script src="/bundle.js"></script></body></html>`,
    });
  });
  const page = await context.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  async function submitDecision() {
    await Promise.all([
      page.waitForResponse(r => r.url().endsWith('/api/talent/simulations') && r.request().postDataJSON()?.action === 'decide'),
      page.getByRole('button', {name:'Registrar decisión y ver consecuencia', exact:true}).click(),
    ]);
    await expect(page.getByRole('status')).not.toHaveText('Procesando…');
  }

  const fixtures = JSON.parse(
    await readFile("tests/fixtures/talent-simulation-paths.v1.json", "utf8"),
  );
  const journeys = [];
  for (const f of fixtures) {
    await page.goto(origin + "/talent/simulaciones");
    await page.getByLabel("Organización", { exact: true }).fill(pg.ORG_A);
    await page.getByLabel("Postulación", { exact: true }).fill(pg.ids.appA);
    await page.getByLabel("Puesto", { exact: true }).selectOption(f.case);
    if (f.case === "account_manager")
      await page.getByLabel("Modalidad", { exact: true }).selectOption("team");
    await page
      .getByRole("button", { name: "Iniciar simulación", exact: true })
      .click();
    for (let i = 0; i < f.choices.length; i++) {
      const index = ["verify", "fast", "coordinate"].indexOf(f.choices[i]);
      await expect(page.getByRole("radio").first()).toBeVisible();
      await page.getByRole("radio").nth(index).check();
      await page
        .getByLabel(
          "Justificación: prioridad, evidencia, límites y seguimiento",
        )
        .fill("Verifico impacto y evidencia; acuerdo límites y responsables.");
      await submitDecision();
    }
    await expect(
      page.getByRole("heading", {
        name: `Recorrido y desempeño simulado · ${f.score}/100`,
      }),
    ).toBeVisible();
    await page
      .getByLabel("Justificación de revisión", { exact: true })
      .fill("Revisé todas las decisiones y las consecuencias del caso.");
    await page
      .getByRole("button", {
        name: "Guardar revisión en Evidence Room",
        exact: true,
      })
      .click();
    await expect(page.getByRole("status")).toContainText(
      "Revisión guardada en Evidence Room.",
    );
    const status = await page.getByRole("status").textContent(),
      id = status.split("ID: ")[1];
    const saved = (
      await pg.as(
        pg.users.recruiterA,
        "select notes,score from public.talent_assessments where id=$1",
        [id],
      )
    ).rows[0];
    check(saved.score === f.score, "browser saves reproducible " + f.id);
    const artifact = JSON.parse(saved.notes);
    check(
      artifact.simulation.attempt.runs.length === 3,
      "three chapters persisted " + f.id,
    );
    check(
      JSON.stringify(
        artifact.simulation.attempt.runs.flatMap((r) =>
          r.commands.map((c) => c.choice),
        ),
      ) === JSON.stringify(f.choices),
      "exact chained transcript " + f.id,
    );
    await page
      .getByLabel("ID de evaluación guardada", { exact: true })
      .fill(id);
    await page
      .getByRole("button", { name: "Abrir informe revisado", exact: true })
      .click();
    await expect(
      page.getByRole("heading", {
        name: `Recorrido y desempeño simulado · ${f.score}/100`,
      }),
    ).toBeVisible();
    journeys.push({
      fixture: f.id,
      assessmentId: id,
      score: saved.score,
      mode: artifact.simulation.mode,
      source: "browser → actual route → adapter → PGlite foundation RLS",
    });
    await page.screenshot({
      path: join(output, f.id + "-390.png"),
      fullPage: true,
    });
  }
  // A second collective attempt verifies Arena and criterion-level human adjustment in the UI.
  await page
    .getByRole("button", { name: "Iniciar simulación", exact: true })
    .click();
  for (let i = 0; i < 6; i++) {
    await page.getByRole("radio").first().check();
    await page
      .getByLabel("Justificación: prioridad, evidencia, límites y seguimiento")
      .fill("El equipo acuerda verificar límites y documentar responsables.");
    await submitDecision();
  }
  await expect(
    page.getByRole("heading", {
      name: "Recorrido y desempeño simulado · 90/100",
    }),
  ).toBeVisible();
  await page
    .getByRole("button", {
      name: "Ver alternativa y consecuencias futuras",
      exact: true,
    })
    .click();
  await expect(page.getByText(/Puntuación ilustrativa:/)).toBeVisible();
  checks.push("counterfactual rendered from real engine");
  await page
    .getByLabel("Ajustar Criterio y límites profesionales", { exact: true })
    .check();
  await page.getByLabel("Nueva puntuación", { exact: true }).fill("80");
  await page
    .getByLabel("Motivo del ajuste", { exact: true })
    .fill("La justificación del equipo requiere aclarar una dependencia.");
  await page
    .getByLabel("Justificación de revisión", { exact: true })
    .fill("Revisión humana con ajuste explícito y evidencia conservada.");
  await page
    .getByRole("button", {
      name: "Guardar revisión en Evidence Room",
      exact: true,
    })
    .click();
  await expect(page.getByRole("status")).toContainText(
    "Revisión guardada en Evidence Room.",
  );
  const adjustedId = (await page.getByRole("status").textContent()).split(
    "ID: ",
  )[1];
  const adjusted = (
    await pg.as(
      pg.users.recruiterA,
      "select score,notes from public.talent_assessments where id=$1",
      [adjustedId],
    )
  ).rows[0];
  check(
    adjusted.score === 82,
    "human criterion adjustment persists weighted score and reason",
  );
  await page
    .getByRole("button", {
      name: "Comparar recorridos completados (2)",
      exact: true,
    })
    .click();
  await expect(
    page.getByText("Recorrido 2: 100/100 antes de revisión humana.").first(),
  ).toBeVisible();
  checks.push("Team Challenge Arena compares collective attempts");
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    check(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      "no horizontal overflow at " + width,
    );
  }
  await page.screenshot({
    path: join(output, "studio-1440.png"),
    fullPage: true,
  });
  // PostgreSQL enforces isolation even if a caller bypasses the HTTP scope check.
  const id = journeys[0].assessmentId;
  for (const user of [
    pg.users.candidateA,
    pg.users.recruiterB,
    pg.users.outsider,
    pg.users.hmA2,
  ])
    check(
      (
        await pg.as(
          user,
          "select id from public.talent_assessments where id=$1",
          [id],
        )
      ).rows.length === 0,
      "RLS denies " + user,
    );
  await expect(
    api({
      action: "start",
      case: "customer_support",
      organizationId: pg.ORG_B,
    }),
  ).resolves.toHaveProperty("status", 403);
  const denied = await api({
    action: "start",
    case: "customer_support",
    applicationId: pg.ids.appB,
  });
  check(denied.status === 404, "cross-tenant application denied");
  await pg.db.query(
    `insert into public.talent_consents(organization_id,candidate_id,purpose,granted,policy_version,recorded_by) values($1,$2,'assessments',false,'fixture-v2',$3)`,
    [pg.ORG_A, pg.ids.candA, pg.users.recruiterA],
  );
  check(
    (await api({ action: "start", case: "customer_support" })).status === 403,
    "revoked assessment consent denies access",
  );
  const tables = (
    await pg.db.query(
      "select table_name from information_schema.tables where table_schema='public' and (table_name like '%progress%' or table_name like '%academic%')",
    )
  ).rows;
  check(tables.length === 0, "no academic tables required or modified");
  check(errors.length === 0, "no browser runtime errors");
  await writeFile(
    join(output, "browser-postgres.json"),
    JSON.stringify(
      {
        status: "PASS",
        node: process.version,
        chromium: browser.version(),
        journeys,
        checks,
        errors,
        limits:
          "Verified identity and production baseline are fixtures. Does not certify live Supabase Auth, full Next routing, or production schema. No production access.",
      },
      null,
      2,
    ) + "\n",
  );
  console.log(
    JSON.stringify({
      status: "PASS",
      journeys: journeys.length,
      checks: checks.length,
      evidence: output,
    }),
  );
} finally {
  await browser?.close();
  await pg.close();
  await rm(folder, { recursive: true, force: true });
}
