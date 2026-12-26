import { createServerSupabase } from "../../../../lib/supabase-server";
import { performanceReviewsEnabled } from "../../../../lib/perf/feature";
import { label } from "../../../../lib/perf/competencies";
import { exportResponse } from "../../../../lib/perf/export";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Exporta la analítica histórica (agregados con 5+ evaluados). Permisos y auditoría en las RPC. */
export async function GET(req: Request) {
  if (!performanceReviewsEnabled()) return new Response(null, { status: 404 });
  const u = new URL(req.url).searchParams;
  const org = u.get("empresa") ?? "";
  const group = u.get("agrupar") ?? "organization";
  const from = u.get("desde"), to = u.get("hasta"), mode = u.get("modalidad");
  const leader = u.get("vista") === "lider";
  const format = u.get("formato") === "xls" ? "xls" : "csv";
  if (!UUID.test(org) || !["organization", "department", "team", "position"].includes(group)
    || (from && !DATE.test(from)) || (to && !DATE.test(to)) || (mode && !["90", "180", "360", "adhoc", "custom"].includes(mode))) return new Response(null, { status: 400 });
  const sb = await createServerSupabase();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return new Response(null, { status: 401 });
  const { data, error } = await sb.rpc("perf_org_analytics", { p_org: org, p_group: group, p_from: from || null, p_to: to || null, p_mode: mode || null, p_scope_leader: leader });
  if (error) return new Response(null, { status: 403 });
  await sb.rpc("perf_log_org_export", { p_org: org, p_kind: `analytics:${leader ? "leader" : "exec"}:${group}:${format}` });
  const rows = ((data ?? []) as { cycle_name: string; starts_on: string; group_label: string; competency_key: string; evaluated: number; avg_level: number; avg_gap: number | null; below_required: number; low: number; mid: number; high: number }[])
    .map(r => [r.cycle_name, r.starts_on, r.group_label, label(r.competency_key), r.evaluated, Number(r.avg_level), r.avg_gap == null ? null : Number(r.avg_gap), r.below_required, r.low, r.mid, r.high]);
  return exportResponse(format, `analitica_desempeno_${group}`,
    ["ciclo", "inicio", "grupo", "competencia", "evaluados", "nivel_promedio", "brecha_promedio", "bajo_requerido", "nivel_bajo", "nivel_medio", "nivel_alto"], rows);
}
