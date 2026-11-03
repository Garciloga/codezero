import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { createServer } from "node:http";
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { fixture } from "./helpers/talent-simulation-db-double.mjs";
// Exercise the actual Next route and actual persistence adapter over HTTP.
// Only authentication and Supabase transport are replaced: this is not a live RLS test.
const double = new URL(
  "./helpers/talent-simulation-db-double.mjs",
  import.meta.url,
).href;
const hooks = registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "server-only")
      return { url: "data:text/javascript,export{}", shortCircuit: true };
    if (
      context.parentURL?.endsWith("/simulations/server.ts") &&
      (specifier === "../server/authz.ts" ||
        specifier === "../../supabase-server")
    )
      return { url: double, shortCircuit: true };
    return next(specifier, context);
  },
});
const { POST } = await import("../app/api/talent/simulations/route.ts");
hooks.deregister();
const fixtures = JSON.parse(
  readFileSync(
    new URL("./fixtures/talent-simulation-paths.v1.json", import.meta.url),
    "utf8",
  ),
);
test("HTTP: three signed complete journeys, human review, save, reload and security negatives", async () => {
  process.env.TALENT_SIMULATIONS_ENABLED = "1";
  process.env.TALENT_SIMULATIONS_EDITORIAL_APPROVED = "1";
  process.env.TALENT_SIMULATIONS_SIGNING_SECRET =
    "test-only-000000000000000000000000000";
  let base;
  const server = createServer(async (req, res) => {
    try {
      let body = "";
      for await (const chunk of req) body += chunk;
      const response = await POST(
        new Request(base + req.url, {
          method: "POST",
          headers: req.headers,
          body,
        }),
      );
      res.writeHead(response.status, Object.fromEntries(response.headers));
      res.end(await response.text());
    } catch (error) {
      res.writeHead(500);
      res.end(String(error));
    }
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  base = "http://127.0.0.1:" + server.address().port;
  const scope = { organizationId: "org-a", applicationId: "app-a" };
  const call = async (body, origin = base) => {
    const r = await fetch(base + "/api/talent/simulations", {
      method: "POST",
      headers: { origin, "content-type": "application/json" },
      body: JSON.stringify({ ...scope, ...body }),
    });
    return { status: r.status, data: await r.json() };
  };
  const evidence = [];
  try {
    for (const f of fixtures) {
      let r = await call({ action: "start", case: f.case });
      assert.equal(r.status, 200);
      let token = r.data.token;
      for (let i = 0; i < f.choices.length; i++) {
        r = await call({
          action: "decide",
          token,
          command: {
            requestId: "http-" + i,
            node: r.data.view.node,
            choice: f.choices[i],
            reason: "Priorizo impacto y registro límites y responsables.",
            confidence: 60,
            assistance: "independent",
          },
        });
        assert.equal(r.status, 200, JSON.stringify(r.data));
        token = r.data.token;
      }
      assert.equal(r.data.view.finished, true);
      assert.equal(r.data.report.score, f.score);
      const review = {
        rationale: "Revisé el recorrido completo con sus consecuencias.",
        adjustments: {},
      };
      const saved = await call({ action: "save", token, review });
      assert.equal(saved.status, 200);
      const retry = await call({ action: "save", token, review });
      assert.deepEqual(retry, saved);
      assert.equal(
        (
          await call({
            action: "save",
            token,
            review: {
              ...review,
              rationale: "Intento reemplazar una revisión ya guardada.",
            },
          })
        ).status,
        409,
      );
      const loaded = await call({
        action: "load",
        assessmentId: saved.data.assessmentId,
      });
      assert.equal(loaded.status, 200);
      assert.equal(loaded.data.reviewedReport.score, f.score);
      assert.equal(loaded.data.reviewedReport.reviewRequired, false);
      assert.equal(
        (
          await call({
            action: "decide",
            token: token + "tampered",
            command: {},
          })
        ).status,
        400,
      );
      assert.equal(
        (await call({ action: "save", organizationId: "org-b", token, review }))
          .status,
        403,
      );
      fixture.userId = "other-staff";
      assert.equal((await call({ action: "save", token, review })).status, 400);
      fixture.userId = "staff-a";
      evidence.push({
        fixture: f.id,
        score: f.score,
        decisions: 6,
        assessmentId: saved.data.assessmentId,
        save: "PASS",
        reload: "PASS",
        retry: "PASS",
        conflict: "PASS",
        tokenTampering: "PASS",
        tenantDenied: "PASS",
      });
    }
    assert.equal(
      (
        await call(
          { action: "start", case: "customer_support" },
          "https://untrusted.example",
        )
      ).status,
      403,
    );
    fixture.role = "candidate";
    assert.equal(
      (await call({ action: "start", case: "customer_support" })).status,
      403,
    );
    fixture.role = "recruiter";
    fixture.consent = false;
    assert.equal(
      (await call({ action: "start", case: "customer_support" })).status,
      403,
    );
    fixture.consent = true;
    assert.equal(
      (
        await call({
          action: "start",
          case: "customer_support",
          applicationId: "other-app",
        })
      ).status,
      404,
    );
    process.env.TALENT_SIMULATIONS_ENABLED = "0";
    assert.equal(
      (await call({ action: "start", case: "customer_support" })).status,
      404,
    );
    assert.equal(fixture.rows.size, 3);
    if (process.env.TALENT_SIMULATIONS_WRITE_EVIDENCE === "1") {
      mkdirSync("docs/talent/simulations/evidence", { recursive: true });
      writeFileSync(
        "docs/talent/simulations/evidence/http-journeys.json",
        JSON.stringify(
          {
            kind: "HTTP integration with authentication and database transport doubles; not live RLS or browser E2E",
            node: process.version,
            journeys: evidence,
            educationalWrites: 0,
          },
          null,
          2,
        ) + "\n",
      );
    }
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
