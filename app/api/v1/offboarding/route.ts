import {failureResponse, isFailure, json, offboardingActor, readBody, startRun} from "../../../../lib/offboarding/server";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * POST /api/v1/offboarding — inicia el checklist de salida de una persona.
 * {organizationId, userId, lastDay:"YYYY-MM-DD", shareWithPerson?:boolean}
 * Solo quien puede gestionar bajas de esa persona (owner/admin, o manager con concesión can_offboard sobre su equipo).
 */
export async function POST(req: Request) {
  const body = await readBody(req);
  if (!body) return json({error: "INVALID_BODY"}, 400);
  const actor = await offboardingActor(req, body.organizationId, {mutating: true, rate: ["offboarding-start", 30]});
  if ("error" in actor) return actor.error;
  const r = await startRun(actor, {userId: body.userId, lastDay: body.lastDay, shareWithPerson: body.shareWithPerson});
  return isFailure(r) ? failureResponse(r) : json(r, 201);
}
