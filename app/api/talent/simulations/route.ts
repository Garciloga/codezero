import { randomUUID } from "node:crypto";
import { caseKey } from "../../../../lib/talent/simulations/catalog.ts";
import {
  startSimulation,
  decideSimulation,
  simulationView,
  performanceReport,
  teamArena,
  counterfactual,
} from "../../../../lib/talent/simulations/adapter.ts";
import { seal, unseal } from "../../../../lib/talent/simulations/session.ts";
import {
  simulationScope,
  persistSimulation,
  loadSimulation,
} from "../../../../lib/talent/simulations/server.ts";
import { TalentError } from "../../../../lib/talent/core/index.ts";
export const runtime = "nodejs";
const reply = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
export async function POST(request: Request) {
  try {
    if (![new URL(request.url).origin,process.env.NEXT_PUBLIC_APP_URL?new URL(process.env.NEXT_PUBLIC_APP_URL).origin:null].filter(Boolean).includes(request.headers.get("origin")??""))
      return reply({ error: "FORBIDDEN" }, 403);
    if (!request.headers.get("content-type")?.startsWith("application/json"))
      return reply({ error: "INVALID_INPUT" }, 400);
    const raw = await request.text();
    if (raw.length > 150000) return reply({ error: "PAYLOAD_TOO_LARGE" }, 413);
    const body = JSON.parse(raw);
    if (
      typeof body.organizationId !== "string" ||
      typeof body.applicationId !== "string"
    )
      return reply({ error: "INVALID_INPUT" }, 400);
    const { ctx } = await simulationScope(
      body.organizationId,
      body.applicationId,
    );
    if (body.action === "load" && typeof body.assessmentId === "string")
      return reply({
        reviewedReport: await loadSimulation(
          body.organizationId,
          body.applicationId,
          body.assessmentId,
        ),
      });
    const scope = {
      organizationId: ctx.organizationId,
      applicationId: body.applicationId,
      userId: ctx.userId,
    };
    const secret = process.env.TALENT_SIMULATIONS_SIGNING_SECRET ?? "";
    if (body.action === "start") {
      if (
        body.mode !== undefined &&
        !["individual", "team"].includes(body.mode)
      )
        return reply({ error: "INVALID_INPUT" }, 400);
      const session = {
        ...scope,
        expires: Date.now() + 2 * 60 * 60 * 1000,
        simulation: startSimulation(
          caseKey(body.case),
          randomUUID(),
          body.mode ?? "individual",
        ),
      };
      return reply({
        token: seal(session, secret),
        view: simulationView(session.simulation),
      });
    }
    if (body.action === "arena") {
      if (
        !Array.isArray(body.tokens) ||
        body.tokens.length < 2 ||
        body.tokens.length > 12
      )
        return reply({ error: "INVALID_INPUT" }, 400);
      const sims = body.tokens.map(
        (t: string) => unseal(t, secret, scope).simulation,
      );
      return reply({ arena: teamArena(sims) });
    }
    const session = unseal(body.token, secret, scope);
    if (body.action === "counterfactual")
      return reply({
        counterfactual: counterfactual(
          session.simulation,
          body.decision,
          body.alternative,
        ),
      });
    if (body.action === "decide") {
      session.simulation = decideSimulation(session.simulation, body.command);
      const view = simulationView(session.simulation);
      return reply({
        token: seal(session, secret),
        view,
        report: view.finished
          ? performanceReport(session.simulation)
          : undefined,
      });
    }
    if (body.action === "save") {
      if (
        !body.review ||
        typeof body.review.rationale !== "string" ||
        !body.review.adjustments ||
        typeof body.review.adjustments !== "object" ||
        Array.isArray(body.review.adjustments)
      )
        return reply({ error: "INVALID_INPUT" }, 400);
      return reply(
        await persistSimulation(
          scope.organizationId,
          scope.applicationId,
          session.simulation,
          { ...body.review, reviewerId: ctx.userId },
        ),
      );
    }
    return reply({ error: "INVALID_ACTION" }, 400);
  } catch (error) {
    if (error instanceof TalentError)
      return reply(
        { error: error.code },
        error.code === "TALENT_DISABLED"
          ? 404
          : error.code === "TALENT_NOT_FOUND"
            ? 404
            : error.code === "TALENT_IDEMPOTENCY_CONFLICT"
              ? 409
              : 403,
      );
    return reply({ error: "INVALID_SIMULATION_REQUEST" }, 400);
  }
}
