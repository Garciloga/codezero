import {failureResponse, isFailure, json, readBody, routeAccess} from "../../../../../../lib/employee-documents/server";
import {cancelSignature, completeSignature, declineSignature} from "../../../../../../lib/employee-documents/signatures-server";
import {clientAgent, clientIp} from "../../../../../../lib/employee-documents/signatures-policy";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * POST /api/v1/documents/signatures/{id}
 *   {organizationId, userId, action:"sign", consent:true, typedName?}  — la propia persona firma o acusa recibo
 *   {organizationId, userId, action:"decline", reason}                   — la propia persona rechaza, con motivo de 5 a 500 caracteres
 *   {organizationId, userId, action:"cancel"}                            — gestión cancela una solicitud pendiente
 * `userId` es siempre la persona que debe firmar (dueña del archivero).
 */
export async function POST(req: Request, {params}: {params: Promise<{id: string}>}) {
  const {id} = await params;
  const body = await readBody(req);
  if (!body) return json({error: "INVALID_BODY"}, 400);
  const a = await routeAccess(req, body.organizationId, body.userId, {mutating: true, rate: ["emp-docs-sign", 60]});
  if ("error" in a) return a.error;
  if (body.action === "sign") {
    const r = await completeSignature(a, id, {
      typedName: body.typedName, consent: body.consent,
      ip: clientIp(req.headers.get("x-forwarded-for"), req.headers.get("x-real-ip")), userAgent: clientAgent(req.headers.get("user-agent")),
    });
    return isFailure(r) ? failureResponse(r) : json(r);
  }
  if (body.action === "decline") {
    const r = await declineSignature(a, id, {reason: body.reason});
    return isFailure(r) ? failureResponse(r) : json(r);
  }
  if (body.action === "cancel") {
    const r = await cancelSignature(a, id);
    return isFailure(r) ? failureResponse(r) : json(r);
  }
  return json({error: "INVALID_ACTION"}, 422);
}
