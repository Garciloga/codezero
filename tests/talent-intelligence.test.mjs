import test from "node:test";
import assert from "node:assert/strict";
import {
  simulate,
  validateSnapshot,
  hiringBenchmarks,
  recruitingIntelligence,
} from "../lib/talent/intelligence/engine.ts";
import { intelligenceHandler } from "../lib/talent/intelligence/http.ts";

const org = "11111111-1111-4111-8111-111111111111",
  client = "22222222-2222-4222-8222-222222222222",
  id = "33333333-3333-4333-8333-333333333333";
const scope = { organizationId: org, clientId: client };
const source = {
  reference: "Fixture sintético de QA; no es un informe de mercado",
  observedAt: "2026-01-01",
  limitations: "Datos ficticios exclusivamente para pruebas.",
};
function cell(key, headcount, demand) {
  return {
    key,
    department: key,
    position: "customer_success",
    headcount,
    demand,
    capacityPerPerson: 100,
    skills: {
      planning: { level: 2, expected: 3, evidenceCount: 3, weight: 2 },
      communication: { level: null, expected: 3, evidenceCount: 0, weight: 1 },
    },
    costs: {
      monthlySalaryCents: 100000,
      hireCents: 20000,
      trainCents: 10000,
      automateCents: 50000,
      currency: "MXN",
    },
    available: 2,
    trainable: Math.min(2, headcount),
    trainingMonths: 3,
  };
}
function snapshot() {
  return {
    ...scope,
    source: structuredClone(source),
    cells: [cell("success", 4, 400), cell("support", 6, 500)],
    turnover: null,
  };
}
function scenario() {
  return {
    name: "QA sintética",
    months: 12,
    demandMultiplier: 1,
    changes: [],
    transfers: [],
  };
}
const now = Date.parse("2026-11-03T00:00:00Z");

test("escenario completo 1: duplicar clientes, desarrollar y comparar costos sin sumar personas ficticias", () => {
  const s = snapshot(),
    before = structuredClone(s),
    plan = { ...scenario(), demandMultiplier: 2 };
  const r = simulate(scope, s, plan, now);
  assert.equal(r.kind, "hypothetical");
  assert.equal(r.totalAdditionalPeople, 8);
  const cs = r.rows[0];
  assert.equal(cs.shortage, 4);
  assert.equal(cs.canDevelop, 2);
  assert.equal(cs.alternatives.hireCents, 4880000);
  assert.equal(cs.alternatives.trainCents, 20000);
  assert.equal(cs.match.score, 67);
  assert.equal(cs.match.coverage, 2 / 3);
  assert.equal(cs.match.explanation[1].gap, null);
  assert.match(cs.explanation, /400 × 2/);
  assert.equal(cs.academy.position, "customer_success");
  assert.deepEqual(s, before);
  assert.equal(
    r.departments.reduce((n, d) => n + d.additionalPeople, 0),
    r.totalAdditionalPeople,
  );
});
test("escenario completo 2: pérdida de colaborador clave y automatización explícita", () => {
  const s = snapshot();
  s.cells = [cell("critical", 1, 100)];
  const plan = {
    ...scenario(),
    changes: [
      {
        cell: "critical",
        hires: 0,
        losses: 1,
        trained: 0,
        automatedCapacity: 0,
      },
    ],
  };
  const lost = simulate(scope, s, plan, now);
  assert.equal(lost.rows[0].headcount, 0);
  assert.equal(lost.rows[0].shortage, 1);
  assert.equal(lost.rows[0].critical, true);
  plan.changes[0].automatedCapacity = 100;
  const automated = simulate(scope, s, plan, now);
  assert.equal(automated.rows[0].shortage, 0);
  assert.equal(automated.rows[0].alternatives.needWithoutAutomation, 1);
  assert.equal(automated.rows[0].headcount, 0);
  assert.equal(automated.rows[0].alternatives.automateCents, 50000);
});
test("escenario completo 3: promoción y reorganización conservan plantilla y muestran backfill", () => {
  const s = snapshot();
  s.turnover = { departures: 2, averageHeadcount: 10, months: 12, source };
  const plan = {
    ...scenario(),
    transfers: [
      { from: "support", to: "success", count: 2, kind: "promotion" },
    ],
  };
  const r = simulate(scope, s, plan, now);
  assert.deepEqual(
    r.rows.map((r) => r.headcount),
    [6, 4],
  );
  assert.deepEqual(
    r.rows.map((r) => r.shortage),
    [0, 1],
  );
  assert.equal(r.turnover.rate, 0.2);
  assert.equal(r.turnover.kind, "observed");
  plan.transfers[0].kind = "reorganization";
  assert.deepEqual(simulate(scope, s, plan, now).departments, r.departments);
});
test("consistencia: rechaza sobreasignación, doble consumo, horizonte insuficiente y capacidades inválidas", () => {
  for (const mutate of [
    (s) => (s.cells[0].capacityPerPerson = 0),
    (s) => (s.cells[0].headcount = -1),
    (s) => (s.cells[0].skills.planning.level = 5),
    (s) => (s.cells[0].headcount = Infinity),
    (s) => (s.cells[0].position = "invented"),
    (s) => s.cells.push(s.cells[0]),
    (s) => (s.source.observedAt = "2099-01-01"),
    (s) => (s.cells[0].email = "private@example.com"),
  ]) {
    const s = snapshot();
    mutate(s);
    assert.throws(() => simulate(scope, s, scenario(), now));
  }
  const plan = {
    ...scenario(),
    changes: [
      {
        cell: "success",
        hires: 0,
        losses: 3,
        trained: 2,
        automatedCapacity: 0,
      },
    ],
  };
  assert.throws(() => simulate(scope, snapshot(), plan, now));
  plan.changes[0].losses = 0;
  plan.months = 1;
  assert.throws(() => simulate(scope, snapshot(), plan, now));
  const huge = snapshot();
  huge.cells[0].costs.monthlySalaryCents = 1e12;
  huge.cells[0].capacityPerPerson = 0.001;
  huge.cells[0].demand = 1e9;
  assert.throws(() =>
    simulate(scope, huge, { ...scenario(), months: 60 }, now),
  );
});
test("aislamiento: rechaza otra organización y otro cliente incluso en memoria", () => {
  assert.throws(
    () => simulate({ ...scope, clientId: id }, snapshot(), scenario(), now),
    /SCOPE_MISMATCH/,
  );
  assert.throws(
    () =>
      simulate({ ...scope, organizationId: id }, snapshot(), scenario(), now),
    /SCOPE_MISMATCH/,
  );
  assert.throws(
    () =>
      recruitingIntelligence(scope, {
        vacancies: [{ organization_id: id, client_id: client }],
        applications: [],
        events: [],
      }),
    /SCOPE_MISMATCH/,
  );
});
test("matching sin evidencia no penaliza, costos desconocidos no se inventan", () => {
  const s = snapshot();
  for (const c of s.cells) {
    c.skills.planning.evidenceCount = 2;
    c.costs.monthlySalaryCents = null;
    c.trainable = null;
  }
  const r = simulate(scope, s, { ...scenario(), demandMultiplier: 2 }, now);
  assert.equal(r.rows[0].match.score, null);
  assert.equal(r.rows[0].match.coverage, 0);
  assert.equal(r.rows[0].canDevelop, null);
  assert.equal(r.rows[0].alternatives.hireCents, null);
  assert.equal(r.turnover, null);
});
test("observados: conversión usa intersección de cohortes, cero no es desconocido, monedas separadas", () => {
  const v = {
    id: "v",
    organization_id: org,
    client_id: client,
    status: "open",
    openings: 2,
    salary_min_cents: 100,
    salary_max_cents: 200,
    currency: "MXN",
    created_at: source.observedAt,
    updated_at: source.observedAt,
  };
  const a = {
    id: "a",
    organization_id: org,
    vacancy_id: "v",
    stage: "hired",
    created_at: "2026-01-01",
  };
  const events = ["sourced", "screening", "hired"].map((to_stage) => ({
    organization_id: org,
    application_id: "a",
    to_stage,
    occurred_at: "2026-01-11",
  }));
  const r = recruitingIntelligence(scope, {
    vacancies: [v],
    applications: [a],
    events,
  });
  assert.equal(r.averageTimeToHireDays, 10);
  assert.equal(r.conversions[0].rate, 1);
  assert.equal(r.conversions[1].rate, 0);
  assert.equal(r.conversions[2].rate, null);
  assert.equal(r.marketBenchmark, null);
  assert.equal(
    recruitingIntelligence(scope, {
      vacancies: [],
      applications: [],
      events: [],
    }).averageTimeToHireDays,
    null,
  );
});
test("benchmark autorizado: mediana anual con procedencia, costos y fuentes; sin mezclar cohortes", () => {
  const input = {
    processes: [
      {
        sourceKey: "referral",
        applications: 10,
        hires: 2,
        costCents: 20000,
        currency: "MXN",
        timeToHireDays: [10, 20],
        source,
      },
    ],
    market: [
      {
        position: "customer_success",
        location: "QA sintética",
        currency: "MXN",
        annualSalaryCents: [500, 100, 300, 200, 400],
        source,
      },
    ],
  };
  const b = hiringBenchmarks(input, now);
  assert.equal(b.market[0].medianCents, 300);
  assert.equal(b.market[0].samples, 5);
  assert.equal(b.processes[0].costPerHireCents, 10000);
  assert.equal(b.processes[0].conversion, 0.2);
  assert.equal(b.processes[0].averageTimeToHireDays, 15);
  assert.deepEqual(b.market[0].source, source);
  input.market[0].annualSalaryCents = [100];
  assert.throws(() => hiringBenchmarks(input, now));
});

function harness() {
  const saved = new Map();
  const audits = [];
  let allowed = true;
  const deps = {
    now: () => now,
    authorize: async (o) => {
      if (!allowed || o !== org) throw Error("TALENT_FORBIDDEN");
    },
    client: async (s) => s.clientId === client,
    recruiting: async () => ({ vacancies: [], applications: [], events: [] }),
    history: async () =>
      [...saved.values()].map(({ id, created_at, engine_version }) => ({
        id,
        created_at,
        engine_version,
      })),
    find: async (s, key) => saved.get(key) ?? null,
    save: async (s, snapshot, scenario) => {
      saved.set(id, {
        id,
        created_at: new Date(now).toISOString(),
        engine_version: "talent.intelligence.v1",
        snapshot: structuredClone(snapshot),
        scenario: structuredClone(scenario),
      });
      return id;
    },
    auditExport: async (s, key) => {
      audits.push(key);
    },
  };
  const handler = intelligenceHandler(deps);
  const request = (body, options = {}) =>
    handler(
      new Request(
        `https://qa.example/api/talent/intelligence?organizationId=${options.org ?? org}&clientId=${options.client ?? client}`,
        {
          method: body ? "POST" : "GET",
          headers: body
            ? {
                "Content-Type": "application/json",
                Origin: options.origin ?? "https://qa.example",
              }
            : {},
          body: body ? JSON.stringify(body) : undefined,
        },
      ),
    );
  return {
    request,
    saved,
    audits,
    revoke: () => {
      allowed = false;
    },
  };
}
test("flujo HTTP real: consultar → simular → guardar → recuperar → exportar con auditoría", async () => {
  const h = harness();
  assert.equal((await h.request()).status, 200);
  const body = {
    action: "simulate",
    snapshot: snapshot(),
    scenario: { ...scenario(), demandMultiplier: 2 },
    authorizedData: true,
  };
  const simulated = await (await h.request(body)).json();
  assert.equal(simulated.report.totalAdditionalPeople, 8);
  assert.equal(h.saved.size, 0);
  const saved = await (await h.request({ ...body, action: "save" })).json();
  assert.equal(saved.id, id);
  assert.equal(h.saved.size, 1);
  const replay = await (await h.request({ action: "replay", id })).json();
  assert.deepEqual(replay.report, simulated.report);
  assert.equal((await h.request({ action: "export", id })).status, 403);
  assert.equal(h.audits.length, 0);
  const exported = await h.request({
    action: "export",
    id,
    authorizedExport: true,
  });
  assert.equal(exported.status, 200);
  assert.match(exported.headers.get("content-disposition"), /attachment/);
  assert.equal(h.audits.length, 1);
  assert.deepEqual((await exported.json()).report, simulated.report);
  h.revoke();
  assert.equal((await h.request({ action: "replay", id })).status, 403);
  assert.equal(
    (await h.request({ action: "export", id, authorizedExport: true })).status,
    403,
  );
});
test("HTTP niega cruces, CSRF, campos sensibles, datos sin autorización y carga excesiva", async () => {
  const h = harness(),
    body = {
      action: "save",
      snapshot: snapshot(),
      scenario: scenario(),
      authorizedData: true,
    };
  assert.equal((await h.request(body, { org: id })).status, 403);
  assert.equal((await h.request(body, { client: id })).status, 404);
  assert.equal(
    (await h.request(body, { origin: "https://evil.example" })).status,
    403,
  );
  assert.equal(
    (await h.request({ ...body, authorizedData: false })).status,
    400,
  );
  assert.equal(
    (
      await h.request({
        ...body,
        snapshot: { ...snapshot(), organizationId: id },
      })
    ).status,
    403,
  );
  assert.equal(
    (
      await h.request({
        ...body,
        snapshot: { ...snapshot(), employeeName: "PII" },
      })
    ).status,
    400,
  );
  assert.equal(
    (await h.request({ ...body, padding: "x".repeat(130000) })).status,
    413,
  );
  assert.equal(h.saved.size, 0);
});
test("HTTP deniega exportar historial corrupto o con versión desconocida y no filtra errores SQL", async () => {
  const h = harness();
  await h.request({
    action: "save",
    snapshot: snapshot(),
    scenario: scenario(),
    authorizedData: true,
  });
  h.saved.get(id).snapshot.clientId = id;
  assert.equal(
    (await h.request({ action: "export", id, authorizedExport: true })).status,
    403,
  );
  assert.equal(h.audits.length, 0);
  h.saved.get(id).snapshot.clientId = client;
  h.saved.get(id).engine_version = "unknown";
  assert.equal((await h.request({ action: "replay", id })).status, 409);
});
