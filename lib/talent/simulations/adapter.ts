import { learnerView, type Command } from "../../detroid/engine.ts";
import {
  compileChapter,
  EMPTY_WORLD,
} from "../../prisma-evolution/narrative/compiler.ts";
import {
  replaySeason,
  chapterFingerprint,
  type SeasonAttempt,
} from "../../prisma-evolution/narrative/season-runtime.ts";
import {
  CASES,
  CRITERIA,
  RUBRIC_VERSION,
  SIMULATION_VERSION,
  anchors,
  simulationArc,
  type CaseKey,
  type Criterion,
} from "./catalog.ts";

export type Simulation = {
  schema: 1;
  id: string;
  case: CaseKey;
  mode: "individual" | "team";
  version: number;
  attempt: SeasonAttempt;
};
export type Review = {
  reviewerId: string;
  rationale: string;
  adjustments: Partial<Record<Criterion, { score: number; reason: string }>>;
};
export function startSimulation(
  key: CaseKey,
  id: string,
  mode: Simulation["mode"] = "individual",
): Simulation {
  return {
    schema: 1,
    id,
    case: key,
    mode,
    version: SIMULATION_VERSION,
    attempt: {
      attemptId: id,
      role: mode === "team" ? "team_leader" : "employee",
      experience: "practiced",
      runs: [],
      comparisonAuthorized: false,
    },
  };
}
export function play(sim: Simulation) {
  if (sim.schema !== 1 || sim.version !== SIMULATION_VERSION)
    throw new Error("VERSION_UNAVAILABLE");
  return replaySeason(simulationArc(sim.case), sim.attempt);
}
export function simulationView(sim: Simulation) {
  const arc = simulationArc(sim.case),
    played = play(sim),
    last = played.at(-1);
  if (last?.state.finished && played.length === arc.length)
    return {
      finished: true,
      stage: arc.length,
      total: arc.length,
      title: "Simulación completa",
      choices: [],
      node: "complete",
      decisions: played.reduce((n, p) => n + p.state.events.length, 0),
    };
  const index =
    last && !last.state.finished ? played.length - 1 : played.length;
  const current = last && !last.state.finished ? last : null;
  const compiled =
    current?.compiled ??
    compileChapter(arc[index], {
      role: sim.attempt.role,
      experience: sim.attempt.experience,
      world: last?.worldAfter ?? EMPTY_WORLD,
    });
  const view = learnerView(compiled.scenario, [
    ...(current ? sim.attempt.runs[index].commands : []),
  ]);
  // No future nodes, alternatives' deltas, rubric scores, or pending effects in active view.
  const event = played.at(-1)?.state.events.at(-1);
  return {
    ...view,
    finished: false,
    stage: index + 1,
    total: arc.length,
    consequence: event
      ? {
          before: event.before,
          after: event.after,
          triggered: event.triggered.length,
        }
      : null,
  };
}
export function decideSimulation(
  sim: Simulation,
  command: Command,
): Simulation {
  if (command.reason.length > 300) throw new Error("REASON_TOO_LONG");
  const played = play(sim),
    runs = [...sim.attempt.runs];
  const prior = runs
    .flatMap((r) => r.commands)
    .find((c) => c.requestId === command.requestId);
  if (prior) {
    if (
      (["node", "choice", "reason", "confidence", "assistance"] as const).some(
        (k) => prior[k] !== command[k],
      )
    )
      throw new Error("IDEMPOTENCY_CONFLICT");
    return sim;
  }
  const view = simulationView(sim);
  if (view.finished) throw new Error("ALREADY_COMPLETE");
  const index = view.stage - 1;
  if (!runs[index]) {
    const compiled = compileChapter(simulationArc(sim.case)[index], {
      role: sim.attempt.role,
      experience: sim.attempt.experience,
      world: played.at(-1)?.worldAfter ?? EMPTY_WORLD,
    });
    runs.push({
      chapterKey: compiled.chapterKey,
      scenarioId: compiled.scenario.id,
      version: sim.version,
      commands: [],
    });
  }
  runs[index] = {
    ...runs[index],
    commands: [...runs[index].commands, command],
  };
  const next = { ...sim, attempt: { ...sim.attempt, runs } };
  play(next);
  return next;
}
export function performanceReport(sim: Simulation) {
  if (!simulationView(sim).finished) throw new Error("INCOMPLETE_SIMULATION");
  const played = play(sim);
  const decisions = played.flatMap((p) =>
    p.state.events.map((e) => {
      const choice = p.compiled.choices.get(e.node + ":" + e.choice)!;
      return {
        chapter: p.chapter.key,
        stage: p.chapter.order,
        scene: p.compiled.scenario.nodes.find((n) => n.id === e.node)!.title,
        label: choice.label["es-MX"],
        node: e.node,
        choice: e.choice,
        reason: e.reason,
        assistance: e.assistance,
        confidence: e.confidence,
        observed: anchors(e.choice),
        immediate: choice.delta,
        after: e.after,
        triggered: e.triggered,
        alternatives: p.compiled.scenario.nodes
          .find((n) => n.id === e.node)!
          .choices.map((c) => ({
            id: c.id,
            label: c.label,
            immediate: c.delta,
            later: c.later ?? [],
          })),
        carry: choice.carry ?? null,
      };
    }),
  );
  const criteria = CRITERIA.map((c) => ({
    ...c,
    observations: decisions.length,
    score: Math.round(
      (decisions.reduce((n, d) => n + d.observed[c.key], 0) /
        decisions.length) *
        25,
    ),
    explanation:
      "Media de anclajes observados / 4 × 100; no evalúa el texto ni la confianza. La justificación requiere revisión humana.",
  }));
  return {
    schema: "talent.simulation.report.v1",
    simulationId: sim.id,
    case: sim.case,
    mode: sim.mode,
    version: sim.version,
    rubric: RUBRIC_VERSION,
    synthetic: true,
    validation: "pending_verification",
    scope:
      "Conducta en este caso ficticio; no demuestra rendimiento laboral real.",
    fingerprints: simulationArc(sim.case).map(chapterFingerprint),
    criteria,
    score: Math.round(
      criteria.reduce((n, c) => n + (c.score * c.weight) / 100, 0),
    ),
    decisions,
    context: played.map((p) => ({
      chapter: p.chapter.key,
      before: p.worldBefore.flags,
      after: p.worldAfter.flags,
      terminal: p.state.node,
      metrics: p.state.metrics,
    })),
    gapBridge: criteria
      .filter((c) => c.score < 75)
      .map((c) => ({
        criterion: c.key,
        practice: c.anchor,
        source: CASES[sim.case].source,
        topic: CASES[sim.case].topic,
        action:
          "Practicar el caso y revisar con una persona; no se asigna ni modifica progreso educativo.",
      })),
    reviewRequired: true,
    automaticHiringDecision: false,
  };
}
export type PerformanceReport = ReturnType<typeof performanceReport>;
/** Deterministic what-if: replace one decision, then use verify for every later decision.
 * This is an illustrative continuation, not a prediction or the participant's observed behaviour.
 */
export function counterfactual(
  sim: Simulation,
  decision: number,
  alternative: string,
) {
  if (!simulationView(sim).finished) throw new Error("INCOMPLETE_SIMULATION");
  const commands = sim.attempt.runs.flatMap((r) => r.commands);
  if (
    !Number.isInteger(decision) ||
    decision < 0 ||
    decision >= commands.length ||
    commands[decision].choice === alternative
  )
    throw new Error("INVALID_COUNTERFACTUAL");
  let branch = startSimulation(sim.case, sim.id, sim.mode);
  commands.slice(0, decision).forEach((c) => {
    branch = decideSimulation(branch, c);
  });
  branch = decideSimulation(branch, {
    ...commands[decision],
    choice: alternative,
  });
  while (!simulationView(branch).finished) {
    const view = simulationView(branch);
    branch = decideSimulation(branch, {
      requestId: "cf-" + view.stage + "-" + view.node,
      node: view.node,
      choice: "verify",
      reason: "Continuación ilustrativa: verificar evidencia y límites.",
      confidence: 50,
      assistance: "guided",
    });
  }
  const report = performanceReport(branch);
  return {
    synthetic: true,
    policy: "Después del cambio se elige verificar en todos los pasos.",
    score: report.score,
    context: report.context,
  };
}
export function reviewedReport(sim: Simulation, review: Review) {
  if (
    !review.reviewerId ||
    review.rationale.trim().length < 10 ||
    review.rationale.length > 600
  )
    throw new Error("REVIEW_REQUIRED");
  const report = performanceReport(sim);
  for (const [key, value] of Object.entries(review.adjustments)) {
    if (
      !CRITERIA.some((c) => c.key === key) ||
      !value ||
      !Number.isInteger(value.score) ||
      value.score < 0 ||
      value.score > 100 ||
      typeof value.reason !== "string" ||
      value.reason.trim().length < 10 ||
      value.reason.length > 300
    )
      throw new Error("INVALID_ADJUSTMENT");
  }
  const criteria = report.criteria.map((c) => ({
    ...c,
    originalScore: c.score,
    score: review.adjustments[c.key]?.score ?? c.score,
    adjustmentReason: review.adjustments[c.key]?.reason ?? null,
  }));
  return {
    ...report,
    criteria,
    score: Math.round(
      criteria.reduce((n, c) => n + (c.score * c.weight) / 100, 0),
    ),
    review,
    reviewRequired: false,
  };
}

/** Arena compares evidence from the same fictional challenge, never employee productivity. */
export function teamArena(sims: Simulation[]) {
  if (
    sims.length < 2 ||
    sims.length > 12 ||
    new Set(sims.map((s) => s.id)).size !== sims.length ||
    sims.some((s) => s.case !== sims[0].case || s.version !== sims[0].version)
  )
    throw new Error("INCOMPARABLE_CHALLENGE");
  const reports = sims.map(performanceReport);
  return {
    synthetic: true,
    case: sims[0].case,
    teams: reports.length,
    criteria: CRITERIA.map((c) => ({
      criterion: c.key,
      scores: reports.map((r) => ({
        simulationId: r.simulationId,
        score: r.criteria.find((x) => x.key === c.key)!.score,
      })),
    })),
    prompt:
      "Compare prioridades y consecuencias, justifique el desacuerdo y acuerde un plan; sin ranking de contratación.",
  };
}
