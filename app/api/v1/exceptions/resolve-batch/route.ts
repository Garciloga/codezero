import { readJson, json, resolveExceptions, ttActor } from "../../../../../lib/time-tracking/server";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
/** POST /api/v1/exceptions/resolve-batch — Body: { organizationId, ids: uuid[] (≤200), resolution, comment? } → resultado por id. */
export async function POST(req: Request) {
  const body = await readJson(req, 32_768); if (!body) return json({ error: "INVALID_JSON" }, 400);
  const a = await ttActor(req, body.organizationId, { mutating: true, need: "manager", rate: ["tt-resolve", 300] }); if ("error" in a) return a.error;
  return resolveExceptions(a, body.ids, body.resolution, body.comment);
}
