// Browser -> real handler/service -> PGlite. Session and Supabase transport are fixtures.
import assert from "node:assert/strict";
import {
  mkdtempSync,
  writeFileSync,
  readFileSync,
  mkdirSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRequire } from "node:module";
import { createServer } from "node:http";
import { chromium } from "playwright";
import { fixture } from "../../tests/talent-07/fixture.mjs";
process.env.TALENT_ENABLED = "1";
process.env.TALENT_HIRING_ENABLED = "1";
const require = createRequire(import.meta.url),
  root = process.cwd(),
  temp = mkdtempSync(join(tmpdir(), "talent07-browser-"));
const out =
  process.env.TALENT07_EVIDENCE_DIR ??
  join(root, "docs/talent/hiring/evidence");
mkdirSync(out, { recursive: true });
const f = await fixture();
let browser, server;
let base;
const errors = [];
const checks = [];
try {
  const loader = join(temp, "loader.cjs");
  writeFileSync(
    loader,
    `const ts=require(${JSON.stringify(require.resolve("typescript"))});module.exports=function(s){return this.resourcePath.endsWith('.css')?'':ts.transpileModule(s,{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText}`,
  );
  writeFileSync(
    join(temp, "entry.tsx"),
    `import React from 'react';import{createRoot}from'react-dom/client';import Workbench from ${JSON.stringify(join(root, "app/talent/[organizationId]/hiring/workbench.tsx"))};createRoot(document.getElementById('root')!).render(<Workbench organizationId=${JSON.stringify(f.ORG_A)}/>);`,
  );
  await new Promise((resolve, reject) =>
    require("next/dist/compiled/webpack/webpack").webpack(
      {
        mode: "development",
        devtool: false,
        entry: join(temp, "entry.tsx"),
        output: { path: temp, filename: "bundle.js" },
        resolve: {
          extensions: [".tsx", ".ts", ".js"],
          modules: [join(root, "node_modules"), "node_modules"],
        },
        module: {
          rules: [
            { test: /\.tsx?$/, use: loader },
            { test: /\.css$/, use: loader },
          ],
        },
      },
      (e, s) =>
        e
          ? reject(e)
          : s.hasErrors()
            ? reject(Error(s.toString({ all: false, errors: true })))
            : resolve(),
    ),
  );
  const css = readFileSync(
    "app/talent/[organizationId]/hiring/hiring.css",
    "utf8",
  );
  // Requests serialize through the single PGlite connection; this is not two-session concurrency.
  let queue = Promise.resolve();
  server = createServer((req, res) => {
    if (req.url.startsWith("/api/")) {
      queue = queue
        .then(async () => {
          let body = "";
          for await (const c of req) body += c;
          const response = await f.route.POST(
            new Request(base + req.url, {
              method: "POST",
              headers: req.headers,
              body,
            }),
            { params: Promise.resolve({ organizationId: f.ORG_A }) },
          );
          res.writeHead(response.status, Object.fromEntries(response.headers));
          res.end(await response.text());
        })
        .catch((e) => {
          res.writeHead(500);
          res.end(JSON.stringify({ code: String(e) }));
        });
      return;
    }
    res.setHeader("Cache-Control", "no-store");
    if (req.url === "/bundle.js") {
      res.setHeader("Content-Type", "text/javascript");
      res.end(readFileSync(join(temp, "bundle.js")));
    } else {
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.end(
        `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0}${css}</style></head><body><div id="root"></div><script src="/bundle.js"></script></body></html>`,
      );
    }
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  base = "http://127.0.0.1:" + server.address().port;
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
    headless: true,
    args: ["--no-sandbox"],
  });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  page.on("pageerror", (e) => errors.push(e.message));
  f.actor.id = f.users.candidateA;
  await page.goto(base);
  await page.getByLabel("Oferta", { exact: true }).selectOption(f.offerId);
  await page.getByRole("button", { name: "Abrir", exact: true }).click();
  await page
    .getByRole("heading", { name: /Condiciones de la oferta/ })
    .waitFor();
  assert.ok(
    await page.getByText("QA conditions. Human review required.").count(),
  );
  checks.push("candidate reads own presented version");
  await page
    .getByLabel("Motivo", { exact: true })
    .fill("Acepto las condiciones presentadas en esta versión.");
  await page.getByRole("button", { name: "Aceptar", exact: true }).click();
  await page.getByText("Aceptada", { exact: true }).waitFor();
  assert.equal(
    (
      await f.db.query(
        "select count(*)::int n from public.talent07_accepted_outbox",
      )
    ).rows[0].n,
    1,
  );
  checks.push("candidate accepts; one atomic handoff");
  f.actor.id = f.users.candidateB;
  await page.getByRole("button", { name: "Actualizar", exact: true }).click();
  await page.getByRole("status").filter({ hasText: "No se pudo" }).waitFor();
  assert.equal(
    await page.getByText("QA conditions. Human review required.").count(),
    0,
  );
  checks.push("foreign candidate denied and previous offer cleared");
  f.actor.id = f.users.hmA;
  await page.getByLabel("Mis ofertas", { exact: true }).uncheck();
  await page.getByLabel("Oferta", { exact: true }).selectOption("");
  await page.getByLabel("Sala", { exact: true }).first().selectOption(f.roomId);
  await page
    .locator("#finalists")
    .getByRole("button", { name: "Abrir", exact: true })
    .click();
  await page.getByRole("heading", { name: "Ana", exact: true }).waitFor();
  assert.ok(
    (await page.locator("main").innerText()).includes("Synthetic simulation"),
  );
  assert.ok(!(await page.locator("main").innerText()).includes("PRIVATE"));
  checks.push(
    "assigned HM sees consented 05/06 cards without private responses",
  );
  for (const [lang, title] of [
    ["en", "Hiring room"],
    ["pt", "Sala de contratação"],
    ["fr", "Salle de recrutement"],
    ["es", "Sala de contratación"],
  ]) {
    await page.getByLabel("Language").selectOption(lang);
    await page.getByRole("heading", { name: title, exact: true }).waitFor();
    assert.equal(await page.locator("main").getAttribute("lang"), lang);
  }
  checks.push("ES/EN/PT/FR navigation");
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      "overflow " + width,
    );
    await page.screenshot({
      path: join(out, "hiring-" + width + ".png"),
      fullPage: true,
    });
  }
  checks.push("no overflow 320/390/768/1440");
  await page.keyboard.press("Tab");
  assert.ok(
    await page.evaluate(() => document.activeElement !== document.body),
  );
  checks.push("keyboard focus reaches controls");
  await f.db.query(
    "insert into public.talent_consents(organization_id,candidate_id,purpose,granted,policy_version,recorded_by) values($1,$2,'sharing_with_client',false,'qa-revoked',$3)",
    [f.ORG_A, f.ids.candA, f.users.candidateA],
  );
  await page.getByRole("button", { name: "Actualizar", exact: true }).click();
  await page
    .getByRole("heading", { name: "Ana", exact: true })
    .waitFor({ state: "detached" });
  checks.push(
    "consent revocation removes evidence in open page on refresh (15s polling bound)",
  );
  assert.deepEqual(errors, []);
  writeFileSync(
    join(out, "browser.json"),
    JSON.stringify(
      {
        kind: "real React + HTTP handler/service/PGlite; verified session, transport and baseline fixtures",
        checks,
        consoleErrors: errors,
        notCertified: [
          "Supabase Auth",
          "real baseline",
          "two-session concurrency",
          "screen reader and axe",
        ],
      },
      null,
      2,
    ) + "\n",
  );
  console.log(
    "PASS browser " +
      checks.length +
      " checks; real route/service/SQL with session/transport fixtures; no live certification",
  );
} finally {
  await browser?.close();
  if (server) await new Promise((r) => server.close(r));
  await f.close();
  rmSync(temp, { recursive: true, force: true });
}
