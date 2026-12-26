import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { createAdminSupabase } from "../../../../lib/admin";
import { screeningEnabled, SCREENING_CHECK_TYPES, TOKEN_RE } from "../../../../lib/screening/feature";
import { inspectUpload, safeFileName } from "../../../../lib/screening/files";
import { consumeRateLimit } from "../../../../lib/rate-limit";
import { createServerSupabase } from "../../../../lib/supabase-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const json = (body: unknown, status: number) => NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });

// Candidate upload through the private consent link (no account). The token RPC authorizes and reserves
// the path; the bytes are inspected (signature, active PDF content, SHA-256) before storage.
export async function POST(req: Request) {
  if (!screeningEnabled()) return json({ error: "NOT_FOUND" }, 404);
  const form = await req.formData().catch(() => null);
  const token = String(form?.get("token") ?? ""), checkType = String(form?.get("checkType") ?? "");
  const file = form?.get("file");
  if (!TOKEN_RE.test(token) || !(SCREENING_CHECK_TYPES as readonly string[]).includes(checkType) || !(file instanceof File)) return json({ error: "SCREENING_INVALID_EVIDENCE" }, 400);
  try {
    const rl = await consumeRateLimit("screening-candidate-upload:" + createHash("sha256").update(token).digest("hex").slice(0, 24), 30, 3600);
    if (!rl.allowed) return json({ error: "SCREENING_TOO_MANY_REQUESTS" }, 429);
  } catch { return json({ error: "SCREENING_UPLOAD_FAILED" }, 503); }
  const bytes = new Uint8Array(await file.arrayBuffer());
  const inspected = inspectUpload(bytes, file.type);
  if (!inspected.ok) return json({ error: inspected.error }, 400);
  const supabase = await createServerSupabase();
  const { data: reserved, error } = await supabase.rpc("screening_candidate_evidence_register", {
    p_token: token, p_check: checkType, p_file_name: safeFileName(file.name), p_mime: inspected.mime, p_size: bytes.length, p_sha: inspected.sha256,
  });
  if (error || !reserved) {
    const code = ["SCREENING_LINK_EXPIRED", "SCREENING_EVIDENCE_LIMIT", "SCREENING_DUPLICATE_FILE"].find(c => error?.message?.includes(c));
    return json({ error: code ?? "SCREENING_INVALID_EVIDENCE" }, 400);
  }
  const { fileId, objectPath } = reserved as { fileId: string; objectPath: string };
  const { error: uploadError } = await createAdminSupabase().storage.from("screening-evidence").upload(objectPath, Buffer.from(bytes), { contentType: inspected.mime, upsert: false });
  await supabase.rpc("screening_candidate_evidence_confirm", { p_token: token, p_file: fileId, p_stored: !uploadError });
  if (uploadError) return json({ error: "SCREENING_UPLOAD_FAILED" }, 503);
  return json({ ok: true }, 201);
}
