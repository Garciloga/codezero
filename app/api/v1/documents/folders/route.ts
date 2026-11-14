import {createFolder, failureResponse, isFailure, json, readBody, routeAccess} from "../../../../../lib/employee-documents/server";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** POST /api/v1/documents/folders — crea una carpeta en el archivero de `userId`. Solo team leader (equipo directo) y admin. */
export async function POST(req: Request) {
  const body = await readBody(req);
  if (!body) return json({error: "INVALID_BODY"}, 400);
  const a = await routeAccess(req, body.organizationId, body.userId, {mutating: true, rate: ["emp-docs-folder", 120]});
  if ("error" in a) return a.error;
  const r = await createFolder(a, {name: body.name, parentId: body.parentId});
  return isFailure(r) ? failureResponse(r) : json(r, 201);
}
