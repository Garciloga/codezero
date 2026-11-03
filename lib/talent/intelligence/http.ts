import {
  simulate,
  recruitingIntelligence,
  type Snapshot,
  type Scenario,
  type Scope,
  type RecruitingData,
} from "./engine.ts";

export type StoredScenario = {
  id: string;
  created_at: string;
  engine_version: string;
  snapshot: Snapshot;
  scenario: Scenario;
};
export type IntelligenceDependencies = {
  authorize(organizationId: string): Promise<void>;
  client(scope: Scope): Promise<boolean>;
  recruiting(scope: Scope): Promise<RecruitingData>;
  history(
    scope: Scope,
  ): Promise<Omit<StoredScenario, "snapshot" | "scenario">[]>;
  find(scope: Scope, id: string): Promise<StoredScenario | null>;
  save(scope: Scope, snapshot: Snapshot, scenario: Scenario): Promise<string>;
  auditExport(scope: Scope, id: string): Promise<void>;
  now?: () => number;
};
const uuid = (v: unknown): v is string =>
  typeof v === "string" &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    v,
  );
const response = (data: unknown, status = 200) =>
  Response.json(data, {
    status,
    headers: {
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
async function boundedJson(request: Request) {
  if (!request.headers.get("content-type")?.startsWith("application/json"))
    throw Error("INTELLIGENCE_INVALID_INPUT");
  const reader = request.body?.getReader();
  if (!reader) throw Error("INTELLIGENCE_INVALID_INPUT");
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    while (true) {
      const r = await reader.read();
      if (r.done) break;
      length += r.value.byteLength;
      if (length > 128000) {
        await reader.cancel();
        throw Error("INTELLIGENCE_TOO_LARGE");
      }
      chunks.push(r.value);
    }
  } finally {
    reader.releaseLock();
  }
  const data = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    data.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return JSON.parse(new TextDecoder().decode(data));
}
/** Injectable transport uses the same authorization and client checks for every read, simulation and export. */
export function intelligenceHandler(deps: IntelligenceDependencies) {
  return async function handle(request: Request): Promise<Response> {
    try {
      const url = new URL(request.url),
        organizationId = url.searchParams.get("organizationId"),
        clientId = url.searchParams.get("clientId");
      if (!uuid(organizationId) || !uuid(clientId))
        return response({ error: "INTELLIGENCE_INVALID_INPUT" }, 400);
      const scope = { organizationId, clientId };
      await deps.authorize(organizationId);
      if (!(await deps.client(scope)))
        return response({ error: "INTELLIGENCE_NOT_FOUND" }, 404);
      if (request.method === "GET") {
        const [data, history] = await Promise.all([
          deps.recruiting(scope),
          deps.history(scope),
        ]);
        return response({
          observed: recruitingIntelligence(scope, data),
          history,
        });
      }
      if (request.method !== "POST")
        return response({ error: "METHOD_NOT_ALLOWED" }, 405);
      if (request.headers.get("origin") !== url.origin)
        return response({ error: "INTELLIGENCE_FORBIDDEN" }, 403);
      const body = await boundedJson(request);
      if (!body || typeof body !== "object" || Array.isArray(body))
        return response({ error: "INTELLIGENCE_INVALID_INPUT" }, 400);
      if (body.action === "export" || body.action === "replay") {
        if (
          Object.keys(body).some(
            (k) => !["action", "id", "authorizedExport"].includes(k),
          ) ||
          !uuid(body.id)
        )
          return response({ error: "INTELLIGENCE_INVALID_INPUT" }, 400);
        const saved = await deps.find(scope, body.id);
        if (!saved) return response({ error: "INTELLIGENCE_NOT_FOUND" }, 404);
        if (saved.engine_version !== "talent.intelligence.v1")
          return response({ error: "INTELLIGENCE_VERSION_CONFLICT" }, 409);
        // Reconstruct, validate and scope-check the stored input; never export client-submitted output.
        const report = simulate(
          scope,
          saved.snapshot,
          saved.scenario,
          deps.now?.() ?? Date.now(),
        );
        if (body.action === "replay") return response({ report });
        if (body.authorizedExport !== true)
          return response({ error: "INTELLIGENCE_FORBIDDEN" }, 403);
        await deps.auditExport(scope, saved.id);
        return new Response(
          JSON.stringify({ savedAt: saved.created_at, report }, null, 2),
          {
            headers: {
              "Content-Type": "application/json; charset=utf-8",
              "Content-Disposition":
                'attachment; filename="talent-intelligence.json"',
              "Cache-Control": "private, no-store",
              "X-Content-Type-Options": "nosniff",
            },
          },
        );
      }
      if (
        !["simulate", "save"].includes(body.action) ||
        Object.keys(body).some(
          (k) =>
            !["action", "snapshot", "scenario", "authorizedData"].includes(k),
        ) ||
        body.authorizedData !== true
      )
        return response({ error: "INTELLIGENCE_INVALID_INPUT" }, 400);
      const report = simulate(
        scope,
        body.snapshot,
        body.scenario,
        deps.now?.() ?? Date.now(),
      );
      const id =
        body.action === "save"
          ? await deps.save(scope, body.snapshot, body.scenario)
          : null;
      return response({ report, id });
    } catch (error) {
      const code = error instanceof Error ? error.message : "";
      if (code === "TALENT_DISABLED") return response({ error: code }, 404);
      if (code === "TALENT_FORBIDDEN" || code === "INTELLIGENCE_SCOPE_MISMATCH")
        return response({ error: "INTELLIGENCE_FORBIDDEN" }, 403);
      if (code === "INTELLIGENCE_TOO_LARGE")
        return response({ error: code }, 413);
      if (
        code === "INTELLIGENCE_INVALID_INPUT" ||
        error instanceof SyntaxError ||
        error instanceof TypeError
      )
        return response({ error: "INTELLIGENCE_INVALID_INPUT" }, 400);
      return response({ error: "INTELLIGENCE_UNAVAILABLE" }, 503);
    }
  };
}
