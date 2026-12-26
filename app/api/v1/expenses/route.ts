import {documentsActor, failureResponse, isFailure, json, readBody} from "../../../../lib/employee-documents/server";
import {deleteExpense, saveExpense, transitionExpense} from "../../../../lib/expenses/server";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * POST /api/v1/expenses — {organizationId, action, …}. La persona sale de la sesión; nunca del cuerpo.
 *   save    {id?, version?, clientKey?, concept, categoryId, spentOn, amount, currency, merchant?, note?, tripId?}
 *   submit | cancel | approve | return | reject  {id, version, reason?}
 *   delete  {id}  (solo borradores propios)
 */
export async function POST(req: Request) {
  const body = await readBody(req);
  if (!body) return json({error: "INVALID_BODY"}, 400);
  const a = await documentsActor(req, body.organizationId, {mutating: true, rate: ["expenses", 120]});
  if ("error" in a) return a.error;
  const r = body.action === "save" ? await saveExpense(a, body) : body.action === "delete" ? await deleteExpense(a, body.id) : await transitionExpense(a, body);
  return isFailure(r) ? failureResponse(r) : json(r);
}
