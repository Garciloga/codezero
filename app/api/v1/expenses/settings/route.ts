import {documentsActor, failureResponse, isFailure, json, readBody} from "../../../../../lib/employee-documents/server";
import {configureExpenses} from "../../../../../lib/expenses/server";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** POST /api/v1/expenses/settings — categorías y recibo obligatorio. Solo owner/admin de la empresa. */
export async function POST(req: Request) {
  const body = await readBody(req);
  if (!body) return json({error: "INVALID_BODY"}, 400);
  const a = await documentsActor(req, body.organizationId, {mutating: true, rate: ["expenses-settings", 120]});
  if ("error" in a) return a.error;
  const r = await configureExpenses(a, body);
  return isFailure(r) ? failureResponse(r) : json(r);
}
