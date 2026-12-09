import { NextResponse } from "next/server";
import { createServerSupabase } from "../../../../lib/supabase-server";
import { createAdminSupabase } from "../../../../lib/admin";
import { isTrustedBrowserRequest } from "../../../../lib/security";
import { consumeRateLimit } from "../../../../lib/rate-limit";
import { performanceReviewsEnabled } from "../../../../lib/perf/feature";

export const runtime = "nodejs";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MIME = new Set(["application/pdf", "image/png", "image/jpeg", "image/webp", "text/plain",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation"]);
const MAX = 10 * 1024 * 1024;
const OFFICE = "application/vnd.openxmlformats-officedocument.";
/** El tipo declarado por el navegador no basta: se comprueba la firma binaria del archivo. */
function signatureMatches(type: string, b: Uint8Array): boolean {
  const starts = (...sig: number[]) => sig.every((v, i) => b[i] === v);
  if (type === "application/pdf") return starts(0x25, 0x50, 0x44, 0x46, 0x2d);
  if (type === "image/png") return starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a);
  if (type === "image/jpeg") return starts(0xff, 0xd8, 0xff);
  if (type === "image/webp") return starts(0x52, 0x49, 0x46, 0x46) && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50;
  if (type.startsWith(OFFICE)) return starts(0x50, 0x4b, 0x03, 0x04);
  if (type === "text/plain") { const head = b.subarray(0, 4096); return !head.includes(0) && !/<\s*(html|script|svg|!doctype)/i.test(new TextDecoder().decode(head)); }
  return false;
}

/** Sube una evidencia privada de un objetivo. Permiso verificado con RLS antes de subir y de nuevo al registrar. */
export async function POST(req: Request) {
  if (!performanceReviewsEnabled()) return NextResponse.json({ error: "DISABLED" }, { status: 404 });
  if (!isTrustedBrowserRequest(req)) return new Response("Invalid request origin", { status: 403 });
  const sb = await createServerSupabase();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return NextResponse.json({ error: "UNAUTHENTICATED" }, { status: 401 });
  if (!(await consumeRateLimit(`perf-evidence:${user.id}`, 20, 600)).allowed) return NextResponse.json({ error: "RATE_LIMITED" }, { status: 429 });
  const form = await req.formData().catch(() => null);
  const file = form?.get("file"), planId = String(form?.get("planId") ?? ""), title = String(form?.get("title") ?? "").trim();
  const kr = String(form?.get("keyResultId") ?? "") || null;
  if (!(file instanceof File) || !UUID.test(planId) || (kr && !UUID.test(kr)) || title.length < 2 || title.length > 160)
    return NextResponse.json({ error: "BAD_INPUT" }, { status: 400 });
  if (!MIME.has(file.type) || file.size < 1 || file.size > MAX) return NextResponse.json({ error: "FILE_NOT_ALLOWED" }, { status: 400 });
  const { data: plan } = await sb.from("perf_development_plans").select("id,organization_id,subject_id,state").eq("id", planId).maybeSingle();
  if (!plan) return NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });
  const safe = file.name.normalize("NFD").replace(/[^A-Za-z0-9._-]+/g, "_").slice(-120) || "archivo";
  const objectPath = `${plan.organization_id}/${plan.id}/${crypto.randomUUID().slice(0, 8)}_${safe}`;
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!signatureMatches(file.type, bytes)) return NextResponse.json({ error: "FILE_NOT_ALLOWED" }, { status: 400 });
  const admin = createAdminSupabase();
  const up = await admin.storage.from("perf-evidence").upload(objectPath, bytes, { contentType: file.type, upsert: false });
  if (up.error) return NextResponse.json({ error: "UPLOAD_FAILED" }, { status: 502 });
  const { error } = await sb.rpc("perf_plan_add_evidence", { p_plan: plan.id, p_title: title, p_url: null, p_kr: kr,
    p_storage_path: `perf-evidence/${objectPath}`, p_content_type: file.type, p_size: file.size });
  if (error) { await admin.storage.from("perf-evidence").remove([objectPath]); return NextResponse.json({ error: "FORBIDDEN" }, { status: 403 }); }
  return NextResponse.json({ ok: true });
}
