import {completeUpload, failureResponse, isFailure, json, prepareUpload, readBody, routeAccess} from "../../../../../lib/employee-documents/server";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * POST /api/v1/documents/upload — subida en dos pasos; el archivo NO viaja por esta función.
 *   {action:"prepare", organizationId, userId, filename, size, folderId?, visibility?, note?}
 *       → {pendingId, signedUrl, contentType, maxBytes}. Después el navegador hace PUT del archivo a signedUrl.
 *   {action:"complete", organizationId, userId, pendingId}
 *       → verifica tamaño por rol (persona 10 MB; team leader/admin 50 MB), firma de bytes, extensión y SHA-256.
 * `userId` es el dueño del archivero (la propia persona, o su equipo directo si eres team leader, o cualquiera si eres admin).
 */
export async function POST(req: Request) {
  const body = await readBody(req);
  if (!body) return json({error: "INVALID_BODY"}, 400);
  const a = await routeAccess(req, body.organizationId, body.userId, {mutating: true, rate: ["emp-docs-upload", 120]});
  if ("error" in a) return a.error;
  if (body.action === "prepare") {
    const r = await prepareUpload(a, {filename: body.filename, size: body.size, folderId: body.folderId, visibility: body.visibility, note: body.note});
    return isFailure(r) ? failureResponse(r) : json(r);
  }
  if (body.action === "complete") {
    const r = await completeUpload(a, body.pendingId);
    return isFailure(r) ? failureResponse(r) : json(r);
  }
  return json({error: "INVALID_ACTION"}, 400);
}
