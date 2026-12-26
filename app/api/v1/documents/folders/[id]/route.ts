import {archiveFolder, failureResponse, isFailure, json, readBody, renameFolder, routeAccess} from "../../../../../../lib/employee-documents/server";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** PATCH /api/v1/documents/folders/{id} — renombra. Solo team leader (equipo directo) y admin. */
export async function PATCH(req: Request, {params}: {params: Promise<{id: string}>}) {
  const {id} = await params;
  const body = await readBody(req);
  if (!body) return json({error: "INVALID_BODY"}, 400);
  const a = await routeAccess(req, body.organizationId, body.userId, {mutating: true, rate: ["emp-docs-folder", 120]});
  if ("error" in a) return a.error;
  const r = await renameFolder(a, id, body.name);
  return isFailure(r) ? failureResponse(r) : json(r);
}

/** DELETE /api/v1/documents/folders/{id} — archiva una carpeta vacía. */
export async function DELETE(req: Request, {params}: {params: Promise<{id: string}>}) {
  const {id} = await params;
  const body = await readBody(req);
  if (!body) return json({error: "INVALID_BODY"}, 400);
  const a = await routeAccess(req, body.organizationId, body.userId, {mutating: true, rate: ["emp-docs-folder", 120]});
  if ("error" in a) return a.error;
  const r = await archiveFolder(a, id);
  return isFailure(r) ? failureResponse(r) : json(r);
}
