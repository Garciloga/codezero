import { readJson, json, resolveExceptions, ttActor } from "../../../../../../lib/time-tracking/server";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
/** POST /api/v1/exceptions/{id}/resolve — Body: { organizationId, resolution: APPROVED_PAID|APPROVED_UNPAID|REJECTED|EXCUSED, comment? } */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = await readJson(req, 8192); if (!body) return json({ error: "INVALID_JSON" }, 400);
  const a = await ttActor(req, body.organizationId, { mutating: true, need: "manager", rate: ["tt-resolve", 300] }); if ("error" in a) return a.error;
  return resolveExceptions(a, [id], body.resolution, body.comment);
}
