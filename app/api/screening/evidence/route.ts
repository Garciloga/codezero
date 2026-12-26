import { NextResponse } from "next/server";
import { createAdminSupabase } from "../../../../lib/admin";
import { screeningEnabled, SCREENING_CHECK_TYPES, UUID_RE } from "../../../../lib/screening/feature";
import { createServerSupabase } from "../../../../lib/supabase-server";
import { inspectUpload, safeFileName } from "../../../../lib/screening/files";
import { DOC_TYPES } from "../../../../lib/screening/model";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const BUCKET = "screening-evidence";
const MIME = new Set(["application/pdf", "image/png", "image/jpeg", "image/webp"]);
const MAX = 10 * 1024 * 1024;
const json = (body: unknown, status: number) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });

// Authorization always runs first through SECURITY DEFINER RPCs with the user's own session;
// the service client is used only afterwards, on the exact object path the RPC returned.
export async function POST(req: Request) {
  if (!screeningEnabled()) return json({ error: "NOT_FOUND" }, 404);
  const form = await req.formData().catch(() => null);
  const caseId = String(form?.get("caseId") ?? ""), checkType = String(form?.get("checkType") ?? "");
  const file = form?.get("file");
  if (!UUID_RE.test(caseId) || !(SCREENING_CHECK_TYPES as readonly string[]).includes(checkType) || !(file instanceof File))
    return json({ error: "SCREENING_INVALID_EVIDENCE" }, 400);
  if (!MIME.has(file.type) || file.size < 1 || file.size > MAX) return json({ error: "SCREENING_INVALID_EVIDENCE" }, 400);
  // Signature must match the declared type; active PDF content is blocked; SHA-256 enables dedupe.
  const bytes = new Uint8Array(await file.arrayBuffer());
  const inspected = inspectUpload(bytes, file.type);
  if (!inspected.ok) return json({ error: inspected.error }, 400);
  const docTypeRaw = String(form?.get("docType") ?? "");
  const docType = (DOC_TYPES as readonly string[]).includes(docTypeRaw) ? docTypeRaw : "";

  const supabase = await createServerSupabase();
  const { data: reserved, error } = await supabase.rpc("screening_evidence_register", {
    p_case: caseId, p_check: checkType, p_file_name: safeFileName(file.name), p_mime: file.type, p_size: file.size,
  });
  if (error || !reserved) {
    const code = ["SCREENING_FORBIDDEN", "SCREENING_CONSENT_REQUIRED", "SCREENING_EVIDENCE_LIMIT"].find(c => error?.message?.includes(c));
    return json({ error: code ?? "SCREENING_INVALID_EVIDENCE" }, code === "SCREENING_FORBIDDEN" ? 404 : 400);
  }
  const { fileId, objectPath } = reserved as { fileId: string; objectPath: string };
  const admin = createAdminSupabase();
  const { error: uploadError } = await admin.storage.from(BUCKET)
    .upload(objectPath, Buffer.from(bytes), { contentType: inspected.mime, upsert: false });
  await supabase.rpc("screening_evidence_confirm", { p_file: fileId, p_stored: !uploadError });
  if (uploadError) return json({ error: "SCREENING_UPLOAD_FAILED" }, 503);
  const { data: fp } = await supabase.rpc("screening_evidence_fingerprint", { p_file: fileId, p_sha: inspected.sha256, p_signature_ok: true, p_doc_type: docType });
  return json({ ok: true, fileId, duplicateOf: (fp as { duplicateOf?: string | null } | null)?.duplicateOf ?? null }, 201);
}

export async function GET(req: Request) {
  if (!screeningEnabled()) return json({ error: "NOT_FOUND" }, 404);
  const fileId = new URL(req.url).searchParams.get("fileId") ?? "";
  if (!UUID_RE.test(fileId)) return json({ error: "NOT_FOUND" }, 404);
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc("screening_evidence_download", { p_file: fileId });
  if (error || !data) return json({ error: "NOT_FOUND" }, 404);
  const { objectPath, fileName } = data as { objectPath: string; fileName: string };
  const { data: signed } = await createAdminSupabase().storage.from(BUCKET)
    .createSignedUrl(objectPath, 60, { download: fileName });
  if (!signed?.signedUrl) return json({ error: "DOCUMENT_UNAVAILABLE" }, 503);
  const res = NextResponse.redirect(signed.signedUrl, 302);
  res.headers.set("Cache-Control", "private, no-store");
  res.headers.set("Referrer-Policy", "no-referrer");
  return res;
}
