import {failureResponse, isFailure, json, readBody, routeAccess, setVisibilityBatch} from "../../../../../lib/employee-documents/server";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * POST /api/v1/documents/batch — publica u oculta hasta 100 documentos de UNA persona.
 * {organizationId, userId, fileIds:[…], visibility:"EMPLOYEE_VISIBLE"|"MANAGEMENT_ONLY"}
 */
export async function POST(req: Request) {
  const body = await readBody(req, 8_192);
  if (!body) return json({error: "INVALID_BODY"}, 400);
  const a = await routeAccess(req, body.organizationId, body.userId, {mutating: true, rate: ["emp-docs-batch", 60]});
  if ("error" in a) return a.error;
  const r = await setVisibilityBatch(a, body.fileIds, body.visibility);
  return isFailure(r) ? failureResponse(r) : json(r);
}
