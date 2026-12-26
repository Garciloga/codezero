import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import {
  startSimulation,
  simulationView,
  decideSimulation,
  performanceReport,
  reviewedReport,
  counterfactual,
  teamArena,
} from "../lib/talent/simulations/adapter.ts";
import { CASES, caseKey } from "../lib/talent/simulations/catalog.ts";
import { evidenceArtifact } from "../lib/talent/simulations/evidence.ts";
import { seal, unseal } from "../lib/talent/simulations/session.ts";
const fixtures = JSON.parse(
  readFileSync(
    new URL("./fixtures/talent-simulation-paths.v1.json", import.meta.url),
    "utf8",
  ),
);
const command = (view, choice, i) => ({
  requestId: "step-" + i,
  node: view.node,
  choice,
  reason: "Verifico el impacto y documento límites y responsables.",
  confidence: 60,
  assistance: "independent",
});
const run = (f) =>
  f.choices.reduce(
    (s, c, i) => decideSimulation(s, command(simulationView(s), c, i)),
    startSimulation(f.case, "00000000-0000-4000-8000-000000000006"),
  );
for (const fixture of fixtures)
  test("versioned complete path: " + fixture.id, () => {
    const sim = run(fixture),
      report = performanceReport(sim);
    assert.equal(simulationView(sim).finished, true);
    assert.equal(report.version, 1);
    assert.equal(report.decisions.length, 6);
    assert.equal(report.score, fixture.score);
    assert.deepEqual(
      report.context.map((c) => c.terminal),
      fixture.terminals,
    );
    assert.deepEqual(
      report,
      performanceReport(JSON.parse(JSON.stringify(sim))),
    );
    const review = {
      reviewerId: "staff-a",
      rationale: "Revisé evidencias y explicaciones de cada decisión.",
      adjustments: {
        judgment: {
          score: 80,
          reason:
            "El candidato documentó un límite pertinente en su justificación.",
        },
      },
    };
    const artifact = evidenceArtifact(sim, review, "org-a", "app-a");
    assert.ok(artifact.notes.length <= 8000);
    assert.equal(artifact.score, reviewedReport(sim, review).score);
    assert.equal(JSON.parse(artifact.notes).simulation.id, sim.id);
    if (process.env.TALENT_SIMULATIONS_WRITE_EVIDENCE === "1") {
      mkdirSync("docs/talent/simulations/evidence", { recursive: true });
      writeFileSync(
        "docs/talent/simulations/evidence/" + fixture.id + ".json",
        JSON.stringify(
          {
            fixture,
            simulation: sim,
            report,
            reviewed: reviewedReport(sim, review),
          },
          null,
          2,
        ) + "\n",
      );
    }
  });
test("all four cases, including Product Specialist, complete on every uniform branch", () => {
  for (const key of Object.keys(CASES))
    for (const choice of ["verify", "fast", "coordinate"]) {
      const sim = run({ case: key, choices: Array(6).fill(choice) });
      assert.equal(simulationView(sim).finished, true);
      assert.equal(performanceReport(sim).synthetic, true);
    }
});
test("all 729 choice sequences per role replay and serialize without impossible branches", () => {
  for (const key of Object.keys(CASES))
    for (let n = 0; n < 729; n++) {
      let value = n;
      const choices = Array.from({ length: 6 }, () => {
        const c = ["verify", "fast", "coordinate"][value % 3];
        value = Math.floor(value / 3);
        return c;
      });
      const sim = run({ case: key, choices });
      assert.equal(performanceReport(sim).decisions.length, 6);
      assert.deepEqual(
        performanceReport(sim),
        performanceReport(JSON.parse(JSON.stringify(sim))),
      );
    }
});
test("early decisions cause delayed effects and alter later context and terminal branch", () => {
  const good = performanceReport(
    run({ case: "customer_support", choices: Array(6).fill("verify") }),
  );
  const bad = performanceReport(
    run({
      case: "customer_support",
      choices: ["fast", "verify", ...Array(4).fill("verify")],
    }),
  );
  assert.deepEqual(good.context[1].before, []);
  assert.equal(bad.context[1].before.length, 1);
  assert.equal(bad.context[1].terminal, "recovery");
  assert.ok(bad.decisions[0].triggered.length);
  assert.notDeepEqual(good.context[1].metrics, bad.context[1].metrics);
});
test("what-if recomputes a full future without modifying the observed transcript", () => {
  const sim = run(fixtures[1]),
    before = JSON.stringify(sim);
  const cf = counterfactual(sim, 0, "verify");
  assert.equal(cf.context[1].terminal, "close");
  assert.equal(JSON.stringify(sim), before);
  assert.deepEqual(cf, counterfactual(sim, 0, "verify"));
});
test("invalid, stale, and conflicting commands fail; exact retry does not score twice", () => {
  const sim = startSimulation("customer_support", "a"),
    c = command(simulationView(sim), "verify", 0),
    next = decideSimulation(sim, c);
  assert.deepEqual(decideSimulation(next, c), next);
  assert.throws(
    () => decideSimulation(next, { ...c, choice: "fast" }),
    /IDEMPOTENCY/,
  );
  assert.throws(
    () => decideSimulation(next, { ...c, requestId: "new" }),
    /STALE/,
  );
  assert.throws(
    () => decideSimulation(sim, { ...c, choice: "missing" }),
    /INVALID_TRANSITION/,
  );
  assert.throws(
    () => decideSimulation(sim, { ...c, reason: "x" }),
    /INVALID_COMMAND/,
  );
  assert.throws(() => performanceReport(sim), /INCOMPLETE/);
  assert.throws(() => caseKey("__proto__"), /INVALID_CASE/);
  assert.throws(() => simulationView({ ...sim, version: 99 }), /VERSION/);
  assert.ok(!JSON.stringify(simulationView(sim)).includes("later"));
});
test("session signature binds actor, organization, application, expiry, and transcript", () => {
  const secret = "fixture-only-signing-key-000000000000",
    scope = {
      organizationId: "org-a",
      applicationId: "app-a",
      userId: "staff-a",
    };
  const session = {
      ...scope,
      expires: 2000,
      simulation: startSimulation("customer_support", "a"),
    },
    token = seal(session, secret);
  assert.deepEqual(unseal(token, secret, scope, 1000), session);
  for (const key of Object.keys(scope))
    assert.throws(
      () => unseal(token, secret, { ...scope, [key]: "other" }, 1000),
      /INVALID_SESSION/,
    );
  assert.throws(() => unseal(token, secret, scope, 2000), /INVALID_SESSION/);
  assert.throws(
    () => unseal(token.replace(/^./, "x"), secret, scope, 1000),
    /INVALID_SESSION/,
  );
  assert.throws(() => seal(session, "short"), /NOT_CONFIGURED/);
});
test("human adjustments preserve originals, require explanations, and do not automate hiring", () => {
  const sim = run(fixtures[0]);
  const review = {
    reviewerId: "staff-a",
    rationale: "Revisé todas las decisiones.",
    adjustments: {
      judgment: {
        score: 80,
        reason: "La justificación muestra límites y reconoce incertidumbre.",
      },
    },
  };
  const report = reviewedReport(sim, review);
  assert.equal(report.criteria[1].originalScore, 75);
  assert.equal(report.criteria[1].score, 80);
  assert.equal(report.automaticHiringDecision, false);
  assert.throws(
    () => reviewedReport(sim, { ...review, rationale: "" }),
    /REVIEW_REQUIRED/,
  );
  assert.throws(
    () =>
      reviewedReport(sim, {
        ...review,
        adjustments: {
          judgment: { score: 101, reason: "Invalid adjustment value" },
        },
      }),
    /INVALID_ADJUSTMENT/,
  );
});
test("team arena only compares distinct complete same-case versioned attempts", () => {
  const a = run(fixtures[0]),
    b = { ...a, id: "other" };
  assert.equal(teamArena([a, b]).teams, 2);
  assert.throws(() => teamArena([a, a]), /INCOMPARABLE/);
  assert.throws(() => teamArena([a, run(fixtures[1])]), /INCOMPARABLE/);
});
test("adapter boundary contains no writes to educational progress or privileged DB client", () => {
  for (const name of [
    "adapter.ts",
    "server.ts",
    "evidence.ts",
    "session.ts",
    "catalog.ts",
  ]) {
    const source = readFileSync("lib/talent/simulations/" + name, "utf8");
    assert.doesNotMatch(
      source,
      /createAdminSupabase|\.from\(['"](?:course|lesson|practice|prisma_season|academic|detroid)/,
    );
  }
});
