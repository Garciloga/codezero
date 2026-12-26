import { createServerSupabase } from "../../../../../lib/supabase-server";
import { createAdminSupabase } from "../../../../../lib/admin";
import { performanceReviewsEnabled } from "../../../../../lib/perf/feature";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Descarga de evidencia: RLS decide si la persona puede leerla; el enlace firmado dura 60 s y fuerza descarga. */
export async function GET(_req: Request, { params }: { params: Promise<{ evidenceId: string }> }) {
  if (!performanceReviewsEnabled()) return new Response(null, { status: 404 });
  const { evidenceId } = await params;
  if (!UUID.test(evidenceId)) return new Response(null, { status: 400 });
  const sb = await createServerSupabase();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return new Response(null, { status: 401 });
  const { data: ev } = await sb.from("perf_plan_evidence").select("storage_path,title,url").eq("id", evidenceId).maybeSingle();
  if (!ev) return new Response(null, { status: 404 });
  if (ev.url) return Response.redirect(ev.url, 302);
  const path = String(ev.storage_path).replace(/^perf-evidence\//, "");
  const signed = await createAdminSupabase().storage.from("perf-evidence").createSignedUrl(path, 60, { download: path.split("/").pop() });
  if (signed.error) return new Response(null, { status: 404 });
  return new Response(null, { status: 302, headers: { Location: signed.data.signedUrl, "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
}
