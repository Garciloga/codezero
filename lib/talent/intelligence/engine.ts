import published from "../../position-curricula/published.json" with { type: "json" };
import type { CompetencyKey } from "../../competency-matrix.ts";

export const ENGINE_VERSION = "talent.intelligence.v1";
export const SKILLS = [
  "communication",
  "diagnosis",
  "data",
  "prioritization",
  "documentation",
  "deescalation",
  "negotiation",
  "planning",
  "technical",
  "collaboration",
] as const satisfies readonly CompetencyKey[];
export type Skill = (typeof SKILLS)[number];
export type Source = {
  reference: string;
  observedAt: string;
  limitations: string;
};
export type Cell = {
  key: string;
  department: string;
  position: string;
  headcount: number;
  demand: number;
  capacityPerPerson: number;
  skills: Partial<
    Record<
      Skill,
      {
        level: number | null;
        expected: number;
        evidenceCount: number;
        weight: number;
      }
    >
  >;
  costs: {
    monthlySalaryCents: number | null;
    hireCents: number | null;
    trainCents: number | null;
    automateCents: number | null;
    currency: string;
  };
  available: number | null;
  trainable: number | null;
  trainingMonths: number | null;
};
export type Snapshot = {
  organizationId: string;
  clientId: string;
  source: Source;
  cells: Cell[];
  turnover: {
    departures: number;
    averageHeadcount: number;
    months: number;
    source: Source;
  } | null;
  hiringData?: HiringData;
};
export type HiringData = {
  processes: {
    sourceKey: "manual" | "referral" | "job_board" | "career_site" | "import";
    applications: number;
    hires: number;
    costCents: number | null;
    currency: string;
    timeToHireDays: number[];
    source: Source;
  }[];
  market: {
    position: string;
    location: string;
    currency: string;
    annualSalaryCents: number[];
    source: Source;
  }[];
};
export type Scenario = {
  name: string;
  months: number;
  demandMultiplier: number;
  changes: {
    cell: string;
    hires: number;
    losses: number;
    trained: number;
    automatedCapacity: number;
  }[];
  transfers: {
    from: string;
    to: string;
    count: number;
    kind: "promotion" | "reorganization";
  }[];
};
export type Scope = { organizationId: string; clientId: string };
const fail = (): never => {
  throw Error("INTELLIGENCE_INVALID_INPUT");
};
function object(v: unknown): asserts v is Record<string, unknown> {
  if (!v || typeof v !== "object" || Array.isArray(v)) fail();
}
function exact(v: unknown, keys: string[]) {
  object(v);
  if (Object.keys(v).some((k) => !keys.includes(k))) fail();
}
function number(
  v: unknown,
  min = 0,
  max = 1e9,
  integer = false,
): asserts v is number {
  if (
    typeof v !== "number" ||
    !Number.isFinite(v) ||
    v < min ||
    v > max ||
    (integer && !Number.isSafeInteger(v))
  )
    fail();
}
function text(v: unknown, max = 160): asserts v is string {
  if (typeof v !== "string" || !v.trim() || v.length > max) fail();
}
function source(v: Source, now: number) {
  exact(v, ["reference", "observedAt", "limitations"]);
  text(v.reference, 300);
  text(v.limitations, 500);
  text(v.observedAt, 40);
  if (
    !Number.isFinite(Date.parse(v.observedAt)) ||
    Date.parse(v.observedAt) > now
  )
    fail();
}
export function assertScope(scope: Scope, snapshot: Snapshot) {
  if (
    !scope.organizationId ||
    !scope.clientId ||
    scope.organizationId !== snapshot.organizationId ||
    scope.clientId !== snapshot.clientId
  )
    throw Error("INTELLIGENCE_SCOPE_MISMATCH");
}
/** Strict allowlist excludes personal identifiers, free-form HR notes and sensitive attributes. */
export function validateSnapshot(s: Snapshot, now = Date.now()) {
  exact(s, [
    "organizationId",
    "clientId",
    "source",
    "cells",
    "turnover",
    "hiringData",
  ]);
  text(s.organizationId);
  text(s.clientId);
  source(s.source, now);
  if (!Array.isArray(s.cells) || !s.cells.length || s.cells.length > 200)
    fail();
  const keys = new Set<string>();
  for (const c of s.cells) {
    exact(c, [
      "key",
      "department",
      "position",
      "headcount",
      "demand",
      "capacityPerPerson",
      "skills",
      "costs",
      "available",
      "trainable",
      "trainingMonths",
    ]);
    text(c.key, 80);
    text(c.department, 80);
    if (keys.has(c.key)) fail();
    keys.add(c.key);
    if (!published.some((p) => p.key === c.position)) fail();
    number(c.headcount, 0, 100000, true);
    number(c.demand);
    number(c.capacityPerPerson, 0.001);
    object(c.skills);
    exact(c.skills, [...SKILLS]);
    for (const skill of Object.values(c.skills)) {
      exact(skill, ["level", "expected", "evidenceCount", "weight"]);
      if (skill.level !== null) number(skill.level, 1, 4, true);
      number(skill.expected, 1, 4, true);
      number(skill.evidenceCount, 0, 100000, true);
      number(skill.weight, 0.001, 100);
    }
    exact(c.costs, [
      "monthlySalaryCents",
      "hireCents",
      "trainCents",
      "automateCents",
      "currency",
    ]);
    if (!/^[A-Z]{3}$/.test(c.costs.currency)) fail();
    for (const k of [
      "monthlySalaryCents",
      "hireCents",
      "trainCents",
      "automateCents",
    ] as const)
      if (c.costs[k] !== null) number(c.costs[k], 0, 1e12, true);
    for (const k of ["available", "trainable", "trainingMonths"] as const)
      if (c[k] !== null)
        number(c[k], 0, k === "trainingMonths" ? 120 : 100000, true);
    if (c.trainable !== null && c.trainable > c.headcount) fail();
  }
  if (s.turnover !== null) {
    exact(s.turnover, ["departures", "averageHeadcount", "months", "source"]);
    number(s.turnover.departures, 0, 100000, true);
    number(s.turnover.averageHeadcount, 0.001, 100000);
    number(s.turnover.months, 1, 120, true);
    source(s.turnover.source, now);
  }
  if (s.hiringData !== undefined) validateHiringData(s.hiringData, now);
}
export function validateHiringData(data: HiringData, now = Date.now()) {
  exact(data, ["processes", "market"]);
  if (
    !Array.isArray(data.processes) ||
    data.processes.length > 100 ||
    !Array.isArray(data.market) ||
    data.market.length > 100
  )
    fail();
  for (const p of data.processes) {
    exact(p, [
      "sourceKey",
      "applications",
      "hires",
      "costCents",
      "currency",
      "timeToHireDays",
      "source",
    ]);
    if (
      !["manual", "referral", "job_board", "career_site", "import"].includes(
        p.sourceKey,
      ) ||
      !/^[A-Z]{3}$/.test(p.currency)
    )
      fail();
    number(p.applications, 0, 1e6, true);
    number(p.hires, 0, p.applications, true);
    if (p.costCents !== null) number(p.costCents, 0, 1e12, true);
    if (!Array.isArray(p.timeToHireDays) || p.timeToHireDays.length > p.hires)
      fail();
    p.timeToHireDays.forEach((n) => number(n, 0, 3650));
    source(p.source, now);
  }
  for (const m of data.market) {
    exact(m, [
      "position",
      "location",
      "currency",
      "annualSalaryCents",
      "source",
    ]);
    if (
      !published.some((p) => p.key === m.position) ||
      !/^[A-Z]{3}$/.test(m.currency)
    )
      fail();
    text(m.location, 100);
    if (
      !Array.isArray(m.annualSalaryCents) ||
      m.annualSalaryCents.length < 5 ||
      m.annualSalaryCents.length > 10000
    )
      fail();
    m.annualSalaryCents.forEach((n) => number(n, 0, 1e12, true));
    source(m.source, now);
  }
}
/** Authorized aggregate imports; source verification remains a documented responsibility of the administrator. */
export function hiringBenchmarks(data: HiringData, now = Date.now()) {
  validateHiringData(data, now);
  return {
    kind: "observed" as const,
    processes: data.processes.map((p) => ({
      ...structuredClone(p),
      conversion: p.applications ? p.hires / p.applications : null,
      costPerHireCents:
        p.costCents === null || !p.hires ? null : p.costCents / p.hires,
      averageTimeToHireDays: p.timeToHireDays.length
        ? p.timeToHireDays.reduce((n, v) => n + v, 0) / p.timeToHireDays.length
        : null,
    })),
    market: data.market.map((m) => {
      const values = [...m.annualSalaryCents].sort((a, b) => a - b),
        mid = Math.floor(values.length / 2);
      return {
        position: m.position,
        location: m.location,
        currency: m.currency,
        period: "annual",
        samples: values.length,
        medianCents:
          values.length % 2 ? values[mid] : (values[mid - 1] + values[mid]) / 2,
        source: structuredClone(m.source),
      };
    }),
    limitations:
      "Agregados importados bajo autorización; verificar fuente, geografía, período, muestra y vigencia. No se extrapola ni se combinan cohortes o monedas.",
  };
}
export function validateScenario(s: Scenario, snapshot: Snapshot) {
  exact(s, ["name", "months", "demandMultiplier", "changes", "transfers"]);
  text(s.name, 120);
  number(s.months, 1, 60, true);
  number(s.demandMultiplier, 0, 20);
  if (
    !Array.isArray(s.changes) ||
    s.changes.length > 200 ||
    !Array.isArray(s.transfers) ||
    s.transfers.length > 200
  )
    fail();
  const cells = new Map(snapshot.cells.map((c) => [c.key, c]));
  const changed = new Set<string>();
  for (const c of s.changes) {
    exact(c, ["cell", "hires", "losses", "trained", "automatedCapacity"]);
    if (!cells.has(c.cell) || changed.has(c.cell)) fail();
    changed.add(c.cell);
    number(c.hires, 0, 100000, true);
    number(c.losses, 0, cells.get(c.cell)!.headcount, true);
    number(c.trained, 0, cells.get(c.cell)!.trainable ?? 0, true);
    number(c.automatedCapacity);
    if (
      c.trained > 0 &&
      (cells.get(c.cell)!.trainingMonths === null ||
        cells.get(c.cell)!.trainingMonths! > s.months)
    )
      fail();
  }
  for (const t of s.transfers) {
    exact(t, ["from", "to", "count", "kind"]);
    if (
      !cells.has(t.from) ||
      !cells.has(t.to) ||
      t.from === t.to ||
      !["promotion", "reorganization"].includes(t.kind)
    )
      fail();
    number(t.count, 1, 100000, true);
  }
  for (const c of snapshot.cells) {
    const change = s.changes.find((x) => x.cell === c.key);
    const outgoing = s.transfers
      .filter((t) => t.from === c.key)
      .reduce((n, t) => n + t.count, 0);
    // Incoming hires/transfers cannot finance outgoing movements in the same scenario.
    if (outgoing + (change?.losses ?? 0) + (change?.trained ?? 0) > c.headcount)
      fail();
  }
}
export function matchCompetencies(c: Cell) {
  const explanation = Object.entries(c.skills).map(([skill, v]) => ({
    skill,
    expected: v.expected,
    observed: v.evidenceCount >= 3 ? v.level : null,
    evidenceCount: v.evidenceCount,
    weight: v.weight,
    gap:
      v.evidenceCount >= 3 && v.level !== null
        ? Math.max(0, v.expected - v.level)
        : null,
  }));
  const total = explanation.reduce((n, v) => n + v.weight, 0),
    known = explanation.filter((v) => v.observed !== null);
  const measuredWeight = known.reduce((n, v) => n + v.weight, 0);
  return {
    score: measuredWeight
      ? Math.round(
          (100 *
            known.reduce(
              (n, v) => n + v.weight * Math.min(1, v.observed! / v.expected),
              0,
            )) /
            measuredWeight,
        )
      : null,
    coverage: total ? measuredWeight / total : null,
    explanation,
    limitation:
      "Afinidad de competencias agregadas; no es aptitud individual ni decisión laboral.",
  };
}
export function simulate(
  scope: Scope,
  snapshot: Snapshot,
  scenario: Scenario,
  now = Date.now(),
) {
  assertScope(scope, snapshot);
  validateSnapshot(snapshot, now);
  validateScenario(scenario, snapshot);
  const rows = snapshot.cells.map((c) => {
    const change = scenario.changes.find((x) => x.cell === c.key) ?? {
      hires: 0,
      losses: 0,
      trained: 0,
      automatedCapacity: 0,
    };
    const incoming = scenario.transfers
        .filter((t) => t.to === c.key)
        .reduce((n, t) => n + t.count, 0),
      outgoing = scenario.transfers
        .filter((t) => t.from === c.key)
        .reduce((n, t) => n + t.count, 0);
    const headcount =
      c.headcount + change.hires - change.losses + incoming - outgoing;
    const demand = c.demand * scenario.demandMultiplier,
      capacity = headcount * c.capacityPerPerson + change.automatedCapacity;
    const shortage = Math.max(
      0,
      Math.ceil((demand - capacity) / c.capacityPerPerson),
    );
    const needWithoutAutomation = Math.max(
      0,
      Math.ceil(
        (demand - headcount * c.capacityPerPerson) / c.capacityPerPerson,
      ),
    );
    const canDevelop =
      c.trainable === null || c.trainingMonths === null
        ? null
        : Math.min(
            shortage,
            c.trainable,
            scenario.months >= c.trainingMonths ? c.trainable : 0,
          );
    const match = matchCompetencies(c);
    const costs = c.costs;
    const hire =
      costs.hireCents === null || costs.monthlySalaryCents === null
        ? null
        : shortage *
          (costs.hireCents + costs.monthlySalaryCents * scenario.months);
    const train =
      canDevelop === null || costs.trainCents === null
        ? null
        : canDevelop * costs.trainCents;
    if (
      (hire !== null && !Number.isSafeInteger(hire)) ||
      (train !== null && !Number.isSafeInteger(train))
    )
      fail();
    return {
      key: c.key,
      department: c.department,
      position: c.position,
      observedHeadcount: c.headcount,
      headcount,
      demand,
      capacity,
      shortage,
      critical: shortage > 0 || headcount <= 1,
      match,
      available: c.available,
      canDevelop,
      academy: match.explanation.some((e) => e.gap !== null && e.gap > 0)
        ? {
            position: c.position,
            href: "/positions?position=" + encodeURIComponent(c.position),
            catalog: "lib/position-curricula/published.json",
            editorialReview: "pending",
            action: "Revisar ruta en Academia; no asignada automáticamente",
          }
        : null,
      alternatives: {
        currency: costs.currency,
        hireCents: hire,
        trainCents: train,
        trainCoverage: canDevelop,
        automateCents: costs.automateCents,
        automateCapacity: change.automatedCapacity,
        needWithoutAutomation,
        limitation:
          "Contratar incluye salario del horizonte y alta. Capacitar solo costo incremental y exige vacante de origen/backfill al mover personas. Automatizar usa costo cotizado total; no presupone reemplazo laboral.",
      },
      explanation: `Demanda ${c.demand} × ${scenario.demandMultiplier}; personas ${c.headcount} + ${change.hires} − ${change.losses} + ${incoming} − ${outgoing}; capacidad ${headcount} × ${c.capacityPerPerson} + ${change.automatedCapacity}; brecha = max(0, ceil((demanda − capacidad) / ${c.capacityPerPerson})).`,
      trained: change.trained,
      trainingLimitation:
        "Capacitar no agrega personas ni capacidad automáticamente; movimientos y productividad deben declararse explícitamente.",
    };
  });
  const departments = [...new Set(rows.map((r) => r.department))]
    .sort()
    .map((department) => ({
      department,
      headcount: rows
        .filter((r) => r.department === department)
        .reduce((n, r) => n + r.headcount, 0),
      additionalPeople: rows
        .filter((r) => r.department === department)
        .reduce((n, r) => n + r.shortage, 0),
    }));
  return {
    version: ENGINE_VERSION,
    kind: "hypothetical" as const,
    organizationId: scope.organizationId,
    clientId: scope.clientId,
    scenario: structuredClone(scenario),
    source: structuredClone(snapshot.source),
    generatedAt: new Date(now).toISOString(),
    rows,
    departments,
    totalAdditionalPeople: rows.reduce((n, r) => n + r.shortage, 0),
    hiring: snapshot.hiringData
      ? hiringBenchmarks(snapshot.hiringData, now)
      : null,
    turnover: snapshot.turnover
      ? {
          kind: "observed" as const,
          rate:
            snapshot.turnover.departures / snapshot.turnover.averageHeadcount,
          months: snapshot.turnover.months,
          source: snapshot.turnover.source,
        }
      : null,
    limitations: [
      "Modelo determinista de capacidad lineal, sin validación predictiva.",
      "Las transferencias presuponen preparación validada por una persona; no deciden promociones.",
      "Disponibilidad declarada y costos internos no representan el mercado.",
      "No se infiere rotación individual ni se toman decisiones laborales automáticas.",
    ],
  };
}
export type Report = ReturnType<typeof simulate>;

export type RecruitingData = {
  vacancies: {
    id: string;
    organization_id: string;
    client_id: string;
    status: string;
    openings: number;
    salary_min_cents: number | null;
    salary_max_cents: number | null;
    currency: string;
    created_at: string;
    updated_at: string;
  }[];
  applications: {
    id: string;
    organization_id: string;
    vacancy_id: string;
    stage: string;
    created_at: string;
  }[];
  events: {
    organization_id: string;
    application_id: string;
    to_stage: string;
    occurred_at: string;
  }[];
};
/** Observations remain separate from simulations. Event conversion is cohort-based, not a funnel guessed from current stage. */
export function recruitingIntelligence(scope: Scope, data: RecruitingData) {
  if (
    data.vacancies.some(
      (v) =>
        v.organization_id !== scope.organizationId ||
        v.client_id !== scope.clientId,
    )
  )
    throw Error("INTELLIGENCE_SCOPE_MISMATCH");
  const vacancyIds = new Set(data.vacancies.map((v) => v.id));
  if (
    data.applications.some(
      (a) =>
        a.organization_id !== scope.organizationId ||
        !vacancyIds.has(a.vacancy_id),
    )
  )
    throw Error("INTELLIGENCE_SCOPE_MISMATCH");
  const apps = new Map(data.applications.map((a) => [a.id, a]));
  if (
    data.events.some(
      (e) =>
        e.organization_id !== scope.organizationId ||
        !apps.has(e.application_id),
    )
  )
    throw Error("INTELLIGENCE_SCOPE_MISMATCH");
  const stages = [
    "sourced",
    "screening",
    "interview",
    "assessment",
    "shortlisted",
    "offer",
    "hired",
  ];
  const reached = stages.map(
    (stage) =>
      new Set(
        data.events
          .filter((e) => e.to_stage === stage)
          .map((e) => e.application_id),
      ),
  );
  const conversions = stages
    .slice(0, -1)
    .map((from, i) => ({
      from,
      to: stages[i + 1],
      denominator: reached[i].size,
      numerator: [...reached[i]].filter((id) => reached[i + 1].has(id)).length,
      rate: reached[i].size
        ? [...reached[i]].filter((id) => reached[i + 1].has(id)).length /
          reached[i].size
        : null,
    }));
  const times = data.events
    .filter((e) => e.to_stage === "hired")
    .map(
      (e) =>
        (Date.parse(e.occurred_at) -
          Date.parse(apps.get(e.application_id)!.created_at)) /
        86400000,
    )
    .filter((n) => Number.isFinite(n) && n >= 0);
  const salaries = [...new Set(data.vacancies.map((v) => v.currency))].map(
    (currency) => ({
      currency,
      samples: data.vacancies
        .filter(
          (v) =>
            v.currency === currency &&
            v.salary_min_cents !== null &&
            v.salary_max_cents !== null,
        )
        .map((v) => ({
          minCents: v.salary_min_cents,
          maxCents: v.salary_max_cents,
        })),
    }),
  );
  const dates = [
    ...data.vacancies.map((v) => v.updated_at),
    ...data.events.map((e) => e.occurred_at),
  ]
    .filter((d) => Number.isFinite(Date.parse(d)))
    .sort((a, b) => Date.parse(a) - Date.parse(b));
  return {
    kind: "observed" as const,
    source: "talent_vacancies / talent_applications / talent_pipeline_events",
    firstObservedAt: dates[0] ?? null,
    lastObservedAt: dates.at(-1) ?? null,
    vacancies: data.vacancies.length,
    openings: data.vacancies
      .filter((v) => v.status === "open")
      .reduce((n, v) => n + v.openings, 0),
    applications: apps.size,
    averageTimeToHireDays: times.length
      ? times.reduce((n, v) => n + v, 0) / times.length
      : null,
    timeSamples: times.length,
    conversions,
    salaries,
    marketBenchmark: null,
    processCosts: null,
    candidateSources: null,
    limitations: [
      "Salarios publicados internos, sin periodicidad contractual; no son benchmark de mercado.",
      "Tiempo desde postulación hasta evento hired; no mide apertura a cobertura.",
      "Conversión por aplicaciones con eventos observados, sin inferir etapas omitidas.",
      "Costos y fuentes de candidatos no disponibles en este adaptador; no se consultan datos personales.",
    ],
  };
}
