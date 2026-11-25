import {createServerSupabase} from "../../../../../lib/supabase-server";
import {BUCKET, completeUpload, documentsActor, failureResponse, isFailure, isUuid, json, prepareUpload, readBody, resolveAccess} from "../../../../../lib/employee-documents/server";
import {requestSignature} from "../../../../../lib/employee-documents/signatures-server";
import {buildPdf} from "../../../../../lib/inventory/pdf.mjs";
import {KINDS, SIGN_KIND, TITLES, responsivaBlocks} from "../../../../../lib/inventory/responsiva.mjs";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * POST /api/v1/inventory/responsiva {organizationId, assetId, kind, damageNote?}
 * 1) Inventory data comes from the user's own session (RPC checks operate permission at the asset location).
 * 2) The PDF is stored in the signer's private archive through the existing validated upload (byte sniffing + SHA-256).
 * 3) A simple-signature/acknowledgement request is created with the existing Documents rules (management only, never self).
 * The document is NOT signed until the employee confirms it in Mis firmas y acuses.
 */
export async function POST(req: Request) {
  const body = await readBody(req);
  if (!body) return json({error: "INVALID_BODY"}, 400);
  const {organizationId: org, assetId, kind} = body;
  if (!isUuid(org) || !isUuid(assetId) || typeof kind !== "string" || !KINDS.includes(kind)) return json({error: "INVALID_REQUEST"}, 422);
  const damageNote = typeof body.damageNote === "string" ? body.damageNote.slice(0, 1000) : "";
  if (kind === "damage" && !damageNote.trim()) return json({error: "DAMAGE_NOTE_REQUIRED"}, 422);
  const actor = await documentsActor(req, org, {mutating: true, rate: ["inv-responsiva", 30]});
  if ("error" in actor) return actor.error;
  const supabase = await createServerSupabase();
  const {data: src, error: srcError} = await supabase.rpc("inventory_responsiva_source", {p_org: org, p_asset: assetId, p_kind: kind});
  if (srcError) return json({error: srcError.code === "42501" ? "FORBIDDEN" : srcError.code === "23514" ? "INVALID_ASSET_STATE" : "INVENTORY_UNAVAILABLE"}, srcError.code === "42501" ? 403 : 409);
  const source = src as {signer_id?: unknown; asset?: {tag?: unknown}};
  if (!isUuid(source?.signer_id)) return json({error: "INVENTORY_UNAVAILABLE"}, 503);
  if (source.signer_id === actor.userId) return json({error: "CANNOT_REQUEST_SELF"}, 403);
  const access = await resolveAccess(actor, source.signer_id);
  if (!access) return json({error: "ARCHIVE_FORBIDDEN"}, 403);
  let bytes: Uint8Array;
  try { bytes = buildPdf(responsivaBlocks(kind, src, {damageNote}), {title: TITLES[kind as keyof typeof TITLES]}); }
  catch { return json({error: "INVENTORY_UNAVAILABLE"}, 503); }
  const stamp = new Date().toISOString().slice(0, 10);
  const filename = `${TITLES[kind as keyof typeof TITLES]} ${String(source.asset?.tag ?? "").replace(/[^\w.-]+/g, "-").slice(0, 60)} ${stamp}.pdf`;
  const prepared = await prepareUpload(access, {filename, size: bytes.length, visibility: "EMPLOYEE_VISIBLE", note: "Generado por Inventory 360°"});
  if (isFailure(prepared)) return failureResponse(prepared);
  const {error: upError} = await actor.admin.storage.from(BUCKET).upload(prepared.path, bytes, {contentType: "application/pdf", upsert: false});
  if (upError) return json({error: "UPLOAD_UNAVAILABLE"}, 503);
  const file = await completeUpload(access, prepared.pendingId);
  if (isFailure(file)) return failureResponse(file);
  const signature = await requestSignature(access, {fileId: file.id, kind: SIGN_KIND[kind as keyof typeof SIGN_KIND], title: TITLES[kind as keyof typeof TITLES]});
  if (isFailure(signature)) return json({error: signature.error, fileId: file.id}, signature.status);
  const {error: linkError} = await supabase.rpc("inventory_asset_document_link", {p_org: org, p_asset: assetId, p_kind: kind, p_file: file.id, p_signer: source.signer_id, p_request: signature.id});
  if (linkError) return json({error: "LINK_UNAVAILABLE", fileId: file.id, requestId: signature.id}, 503);
  return json({fileId: file.id, requestId: signature.id, status: "PENDING"}, 201);
}
