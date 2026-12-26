import {documentsActor, failureResponse, isFailure, json, readBody} from "../../../../../lib/employee-documents/server";
import {completeItemFile, prepareItemFile, removeItem} from "../../../../../lib/trips/server";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** POST /api/v1/trips/files — {action: prepare|complete|remove}. Mismo patrón de dos pasos que los recibos. */
export async function POST(req: Request) {
  const body = await readBody(req);
  if (!body) return json({error: "INVALID_BODY"}, 400);
  const a = await documentsActor(req, body.organizationId, {mutating: true, rate: ["trip-files", 120]});
  if ("error" in a) return a.error;
  const r = body.action === "prepare" ? await prepareItemFile(a, body) : body.action === "complete" ? await completeItemFile(a, body.pendingId) : body.action === "remove" ? await removeItem(a, body.itemId, true) : null;
  if (!r) return json({error: "INVALID_ACTION"}, 400);
  return isFailure(r) ? failureResponse(r) : json(r);
}
