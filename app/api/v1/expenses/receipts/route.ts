import {documentsActor, failureResponse, isFailure, json, readBody} from "../../../../../lib/employee-documents/server";
import {completeReceipt, prepareReceipt, removeReceipt} from "../../../../../lib/expenses/server";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** POST /api/v1/expenses/receipts — {action: prepare|complete|remove}. Subida en dos pasos: el archivo no viaja por aquí. */
export async function POST(req: Request) {
  const body = await readBody(req);
  if (!body) return json({error: "INVALID_BODY"}, 400);
  const a = await documentsActor(req, body.organizationId, {mutating: true, rate: ["expense-receipts", 120]});
  if ("error" in a) return a.error;
  const r = body.action === "prepare" ? await prepareReceipt(a, body) : body.action === "complete" ? await completeReceipt(a, body.pendingId) : body.action === "remove" ? await removeReceipt(a, body.id) : null;
  if (!r) return json({error: "INVALID_ACTION"}, 400);
  return isFailure(r) ? failureResponse(r) : json(r);
}
