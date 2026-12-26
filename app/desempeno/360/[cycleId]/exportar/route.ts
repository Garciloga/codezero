import { createServerSupabase } from "../../../../../lib/supabase-server";
import { performanceReviewsEnabled } from "../../../../../lib/perf/feature";
import { label } from "../../../../../lib/perf/competencies";
import { exportResponse } from "../../../../../lib/perf/export";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Exporta resultados consolidados (solo agregados con mínimo de 5 evaluados) y el avance. Owner/admin; auditado. */
export async function GET(req: Request, { params }: { params: Promise<{ cycleId: string }> }) {
  if (!performanceReviewsEnabled()) return new Response(null, { status: 404 });
  const { cycleId } = await params;
  const url = new URL(req.url);
  const group = url.searchParams.get("agrupar") ?? "department";
  const format = url.searchParams.get("formato") === "xls" ? "xls" : "csv";
  if (!UUID.test(cycleId) || !["organization", "department", "team", "position"].includes(group)) return new Response(null, { status: 400 });
  const sb = await createServerSupabase();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return new Response(null, { status: 401 });
  const { data: cycle } = await sb.from("perf_review_cycles").select("id,organization_id,name,state").eq("id", cycleId).maybeSingle();
  if (!cycle) return new Response(null, { status: 404 });
  // perf_cycle_group_results valida owner/admin, cierre del ciclo y mínimo de 5; además audita el acceso.
  const { data, error } = await sb.rpc("perf_cycle_group_results", { p_cycle: cycleId, p_group: group });
  if (error) return new Response(null, { status: 403 });
  const { data: progress } = await sb.rpc("perf_cycle_progress", { p_cycle: cycleId });
  await sb.rpc("perf_log_export", { p_cycle: cycleId, p_kind: `group:${group}:${format}` });
  const rows = ((data ?? []) as { group_label: string; competency_key: string; evaluated: number; avg_level: number; avg_gap: number | null }[])
    .map(r => ["resultado", r.group_label, label(r.competency_key), r.evaluated, Number(r.avg_level), r.avg_gap == null ? null : Number(r.avg_gap)]);
  const prog = ((progress ?? []) as { display_name: string | null; status: string; assigned: number; submitted: number }[])
    .map(p => ["avance", p.display_name ?? "", p.status, p.assigned, p.submitted, null]);
  const safeName = cycle.name.normalize("NFD").replace(/[^\w-]+/g, "_").slice(0, 60);
  return exportResponse(format, `desempeno_${safeName}`, ["tipo", "grupo/colaborador", "competencia/estado", "evaluados/asignadas", "nivel/enviadas", "brecha"], [...rows, ...prog]);
}
