import "server-only";
/**
 * Subida en dos pasos para recibos y archivos de reservaciones, con el patrón del archivero:
 * URL firmada de un solo uso → el servidor descarga, comprueba tamaño, contenido real y SHA-256 → la base lo registra.
 * El archivo nunca pasa por el cuerpo de la función y lo no verificado nunca se muestra.
 */
import {createHash, randomUUID} from "node:crypto";
import {SIGNED_DOWNLOAD_SECONDS} from "../employee-documents/policy.ts";
import {fail, isUuid, type DocActor, type Failure} from "../employee-documents/server";
import {MAX_FILE_BYTES, fileRequest, spendFailure, verifiedMime} from "./policy.ts";

export const RECEIPTS_BUCKET = "expense-receipts";
export type FileTarget = "EXPENSE" | "TRIP_ITEM";

/** `targetId` ya se comprobó como propio y editable. */
export async function prepareFile(a: DocActor, target: FileTarget, targetId: string, input: {filename: unknown; size: unknown}): Promise<{pendingId: string; signedUrl: string; contentType: string} | Failure> {
  const file = fileRequest(input.filename, input.size);
  if ("error" in file) return fail(file.error, file.status);
  const bucket = a.admin.storage.from(RECEIPTS_BUCKET), pending = () => a.admin.from("spend_pending_uploads");
  const {data: stale} = await pending().select("id,object_path").eq("organization_id", a.org).eq("user_id", a.userId).lt("expires_at", new Date().toISOString()).limit(20);
  if (stale?.length) {
    await bucket.remove(stale.map(s => String(s.object_path))).catch(() => null);
    await pending().delete().in("id", stale.map(s => s.id));
  }
  const id = randomUUID(), path = `${a.org}/${a.userId}/${id}`;
  const {error} = await pending().insert({id, organization_id: a.org, user_id: a.userId, target, target_id: targetId, object_path: path, filename: file.filename, declared_mime: file.mime, declared_size: file.size});
  if (error) return fail("UNAVAILABLE", 503);
  const signed = await bucket.createSignedUploadUrl(path);
  if (signed.error || !signed.data?.signedUrl) { await pending().delete().eq("id", id); return fail("UNAVAILABLE", 503); }
  return {pendingId: id, signedUrl: signed.data.signedUrl, contentType: file.mime};
}

export async function completeFile(a: DocActor, target: FileTarget, pendingId: unknown): Promise<{id: string; sha256: string; targetId: string} | Failure> {
  if (!isUuid(pendingId)) return fail("EXPENSE_NOT_FOUND", 404);
  const bucket = a.admin.storage.from(RECEIPTS_BUCKET);
  const {data: p} = await a.admin.from("spend_pending_uploads").select("id,object_path,filename,declared_mime,target_id,expires_at")
    .eq("organization_id", a.org).eq("user_id", a.userId).eq("target", target).eq("id", pendingId).maybeSingle();
  if (!p) return fail("EXPENSE_NOT_FOUND", 404);
  const discard = async (f: Failure) => {
    await bucket.remove([String(p.object_path)]).catch(() => null);
    await a.admin.from("spend_pending_uploads").delete().eq("id", p.id);
    return f;
  };
  if (Date.parse(String(p.expires_at)) < Date.now()) return discard(fail("UPLOAD_EXPIRED", 410));
  const dl = await bucket.download(String(p.object_path));
  if (dl.error || !dl.data) return fail("UPLOAD_NOT_FOUND", 404);
  if (dl.data.size < 1) return discard(fail("EMPTY_FILE", 422));
  if (dl.data.size > MAX_FILE_BYTES) return discard(fail("FILE_TOO_LARGE", 413));
  const bytes = new Uint8Array(await dl.data.arrayBuffer()), mime = verifiedMime(bytes, String(p.filename));
  if (!mime || mime !== p.declared_mime) return discard(fail("UNSUPPORTED_FILE", 415));
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  const {error} = await a.admin.rpc(target === "EXPENSE" ? "expense_receipt_add" : "trip_item_attach", {p_org: a.org, p_actor: a.userId, p_pending: p.id, p_mime: mime, p_size: bytes.length, p_sha: sha256});
  if (error) {
    // Un doble clic en "completar" puede encontrar el archivo ya registrado: no se borra lo que sí quedó guardado.
    const {data: still} = await a.admin.from("spend_pending_uploads").select("id").eq("id", p.id).maybeSingle();
    const f = spendFailure(error.message);
    return still ? discard(f) : f;
  }
  return {id: String(p.id), sha256, targetId: String(p.target_id)};
}

export async function removeObjects(a: DocActor, paths: (string | null)[]) {
  const list = paths.filter((p): p is string => Boolean(p));
  if (list.length) await a.admin.storage.from(RECEIPTS_BUCKET).remove(list).catch(() => null);
}
/** Enlace de 60 s y siempre como descarga: un XML o PDF nunca se abre dentro del sitio. */
export async function signedFile(a: DocActor, path: string, filename: string): Promise<{url: string} | Failure> {
  const {data, error} = await a.admin.storage.from(RECEIPTS_BUCKET).createSignedUrl(path, SIGNED_DOWNLOAD_SECONDS, {download: filename});
  return error || !data?.signedUrl ? fail("UNAVAILABLE", 503) : {url: data.signedUrl};
}
