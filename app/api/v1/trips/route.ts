import {documentsActor, failureResponse, isFailure, json, readBody} from "../../../../lib/employee-documents/server";
import {deleteTrip, removeItem, saveItem, saveTrip, transitionTrip} from "../../../../lib/trips/server";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * POST /api/v1/trips — {organizationId, action, …}. La persona sale de la sesión; nunca del cuerpo.
 *   save    {id?, version?, clientKey?, destination, purpose, startsOn, endsOn, budget, currency}
 *   submit | cancel | approve | return | reject  {id, version, reason?} · delete {id} (solo borradores)
 *   item_save {tripId, itemId?, version?, clientKey?, kind, provider, code?, startsAt, startsTz, endsAt?, endsTz?, cost?, currency?, note?} · item_remove {itemId}
 */
export async function POST(req: Request) {
  const body = await readBody(req);
  if (!body) return json({error: "INVALID_BODY"}, 400);
  const a = await documentsActor(req, body.organizationId, {mutating: true, rate: ["trips", 120]});
  if ("error" in a) return a.error;
  const r = body.action === "save" ? await saveTrip(a, body) : body.action === "delete" ? await deleteTrip(a, body.id)
    : body.action === "item_save" ? await saveItem(a, body) : body.action === "item_remove" ? await removeItem(a, body.itemId, false) : await transitionTrip(a, body);
  return isFailure(r) ? failureResponse(r) : json(r);
}
