import {NextResponse} from "next/server";
import {deleteFile, failureResponse, isFailure, json, readBody, routeAccess, signedDownload, updateFile} from "../../../../../lib/employee-documents/server";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** GET /api/v1/documents/{id}?organizationId=…&userId=… — redirige a una URL firmada de 60 s y registra la descarga. */
export async function GET(req: Request, {params}: {params: Promise<{id: string}>}) {
  const {id} = await params;
  const q = new URL(req.url).searchParams;
  const a = await routeAccess(req, q.get("organizationId"), q.get("userId"), {mutating: false, rate: ["emp-docs-download", 300]});
  if ("error" in a) return a.error;
  const r = await signedDownload(a, id);
  if (isFailure(r)) return failureResponse(r);
  const res = NextResponse.redirect(r.url, 302);
  res.headers.set("Cache-Control", "private, no-store");
  res.headers.set("Referrer-Policy", "no-referrer");
  return res;
}

/** PATCH /api/v1/documents/{id} — visibilidad, bloqueo, carpeta, nombre o nota. Cada campo exige el permiso correspondiente. */
export async function PATCH(req: Request, {params}: {params: Promise<{id: string}>}) {
  const {id} = await params;
  const body = await readBody(req);
  if (!body) return json({error: "INVALID_BODY"}, 400);
  const a = await routeAccess(req, body.organizationId, body.userId, {mutating: true, rate: ["emp-docs-update", 240]});
  if ("error" in a) return a.error;
  const r = await updateFile(a, id, {visibility: body.visibility, locked: body.locked, folderId: body.folderId, filename: body.filename, note: body.note});
  return isFailure(r) ? failureResponse(r) : json(r);
}

/** DELETE /api/v1/documents/{id} — borrado lógico. La persona solo borra lo que subió y que no esté bloqueado. */
export async function DELETE(req: Request, {params}: {params: Promise<{id: string}>}) {
  const {id} = await params;
  const body = await readBody(req);
  if (!body) return json({error: "INVALID_BODY"}, 400);
  const a = await routeAccess(req, body.organizationId, body.userId, {mutating: true, rate: ["emp-docs-delete", 120]});
  if ("error" in a) return a.error;
  const r = await deleteFile(a, id);
  return isFailure(r) ? failureResponse(r) : json(r);
}
