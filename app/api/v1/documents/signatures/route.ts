import {failureResponse, isFailure, json, readBody, routeAccess} from "../../../../../lib/employee-documents/server";
import {requestSignature} from "../../../../../lib/employee-documents/signatures-server";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * POST /api/v1/documents/signatures — pide un acuse de recibo o una firma simple sobre un documento del archivero de `userId`.
 * {organizationId, userId, fileId, kind:"ACKNOWLEDGE"|"SIGN", title?, message?, dueOn?:"YYYY-MM-DD"}
 * Solo team leader (equipo directo) y admin. El documento queda visible para la persona y bloqueado.
 */
export async function POST(req: Request) {
  const body = await readBody(req);
  if (!body) return json({error: "INVALID_BODY"}, 400);
  const a = await routeAccess(req, body.organizationId, body.userId, {mutating: true, rate: ["emp-docs-sigreq", 60]});
  if ("error" in a) return a.error;
  const r = await requestSignature(a, {fileId: body.fileId, kind: body.kind, title: body.title, message: body.message, dueOn: body.dueOn});
  return isFailure(r) ? failureResponse(r) : json(r, 201);
}
