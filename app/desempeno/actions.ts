"use server";

import { revalidatePath } from "next/cache";
import { performanceReviewsEnabled } from "../../lib/perf/feature";
import { createServerSupabase } from "../../lib/supabase-server";
import type { ActionResult, GapRow, KeyResultInput, ReviewKind } from "../../lib/perf/types";

// Validación ligera (el repo no usa zod). La validación fuerte vive en las RPC de Postgres.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const KEY = /^[a-z_]{2,40}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const KINDS: ReviewKind[] = ["self", "manager", "peer", "direct_report"];
const isUuid = (v: unknown): v is string => typeof v === "string" && UUID.test(v);
const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

function fail(e: unknown): { ok: false; error: string } {
  const msg = (e as { message?: string })?.message ?? "Error inesperado";
  return { ok: false, error: msg.replace(/^perf:\s*/, "") };
}

// Gestión de ciclos: la RPC SECURITY DEFINER valida owner/admin y organización.
export async function createReviewCycle(input: {
  organizationId: string; name: string; startsOn: string; endsOn: string; includesPeers: boolean;
}): Promise<ActionResult<{ cycleId: string }>> {
  if (!performanceReviewsEnabled()) return { ok: false, error: "Módulo no habilitado" };
  const name = input?.name?.trim() ?? "";
  if (!isUuid(input?.organizationId) || name.length < 2 || name.length > 120 ||
      !DATE.test(input?.startsOn) || !DATE.test(input?.endsOn) || input.endsOn < input.startsOn ||
      typeof input.includesPeers !== "boolean") return { ok: false, error: "Revisa los datos del período" };
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc("perf_upsert_cycle", {
    p_org: input.organizationId, p_name: name, p_starts: input.startsOn, p_ends: input.endsOn,
    p_includes_peers: input.includesPeers, p_state: "open",
  });
  if (error) return fail(error);
  revalidatePath("/desempeno");
  return { ok: true, data: { cycleId: data as string } };
}

// Owner/admin can close or reopen a cycle without destroying historical evidence.
export async function setReviewCycleState(
  cycleId: string, state: "open" | "closed",
): Promise<ActionResult> {
  if (!performanceReviewsEnabled()) return { ok: false, error: "Módulo no habilitado" };
  if (!isUuid(cycleId) || (state !== "open" && state !== "closed"))
    return { ok: false, error: "Ciclo inválido" };
  const supabase = await createServerSupabase();
  const { data: cycle, error: loadError } = await supabase
    .from("perf_review_cycles")
    .select("id,organization_id,name,starts_on,ends_on,includes_peers")
    .eq("id", cycleId).maybeSingle();
  if (loadError || !cycle) return { ok: false, error: "Ciclo no encontrado" };
  const { error } = await supabase.rpc("perf_upsert_cycle", {
    p_org: cycle.organization_id, p_name: cycle.name,
    p_starts: cycle.starts_on, p_ends: cycle.ends_on,
    p_includes_peers: cycle.includes_peers, p_state: state, p_id: cycle.id,
  });
  if (error) return fail(error);
  revalidatePath("/desempeno");
  return { ok: true, data: undefined };
}

// a) Iniciar evaluación (carga las competencias exactas del puesto del evaluado)
export async function startReview(
  cycleId: string,
  subjectId: string,
  kind: ReviewKind,
): Promise<ActionResult<{ reviewId: string }>> {
  if (!performanceReviewsEnabled()) return { ok: false, error: "Módulo no habilitado" };
  if (!isUuid(cycleId) || !isUuid(subjectId) || !KINDS.includes(kind)) return { ok: false, error: "Datos inválidos" };
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc("perf_start_review", { p_cycle: cycleId, p_subject: subjectId, p_kind: kind });
  if (error) return fail(error);
  revalidatePath("/desempeno");
  return { ok: true, data: { reviewId: data as string } };
}

// b) Guardar resultados (borrador o envío final)
export async function saveReview(input: {
  reviewId: string;
  scores: { competency_key: string; score: number | null; comment?: string | null }[];
  overallComment?: string;
  submit: boolean;
}): Promise<ActionResult> {
  if (!performanceReviewsEnabled()) return { ok: false, error: "Módulo no habilitado" };
  const { reviewId, scores, overallComment, submit } = input ?? ({} as typeof input);
  const valid =
    isUuid(reviewId) &&
    Array.isArray(scores) &&
    scores.every(
      (s) =>
        KEY.test(s.competency_key) &&
        (s.score === null || (Number.isInteger(s.score) && s.score >= 1 && s.score <= 5)) &&
        (s.comment == null || (typeof s.comment === "string" && s.comment.length <= 1000)),
    ) &&
    (overallComment == null || overallComment.length <= 4000);
  if (!valid) return { ok: false, error: "Revisa las calificaciones (1 a 5)" };
  if (submit && scores.some((s) => s.score == null)) return { ok: false, error: "Califica todas las competencias antes de enviar" };

  const supabase = await createServerSupabase();
  const { error } = await supabase.rpc("perf_save_review", {
    p_review: reviewId,
    p_scores: scores,
    p_overall_comment: overallComment ?? null,
    p_submit: !!submit,
  });
  if (error) return fail(error);
  revalidatePath("/desempeno");
  revalidatePath(`/desempeno/evaluacion/${reviewId}`);
  return { ok: true, data: undefined };
}

// c) Skills Gap (nivel actual ponderado vs. requerido por el puesto)
export async function getSkillsGap(cycleId: string, subjectId: string): Promise<ActionResult<GapRow[]>> {
  if (!performanceReviewsEnabled()) return { ok: false, error: "Módulo no habilitado" };
  if (!isUuid(cycleId) || !isUuid(subjectId)) return { ok: false, error: "Datos inválidos" };
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc("perf_skills_gap", { p_cycle: cycleId, p_subject: subjectId });
  if (error) return fail(error);
  return { ok: true, data: ((data ?? []) as Record<string, unknown>[]).map(numify) };
}

// Planes de desarrollo (OKR)
export async function upsertPlan(input: {
  id?: string;
  organizationId: string;
  subjectId: string;
  cycleId?: string | null;
  objective: string;
  dueOn?: string | null;
  state?: "draft" | "active" | "completed" | "cancelled";
  targetPositionKey?: string | null;
  keyResults: KeyResultInput[];
}): Promise<ActionResult<{ planId: string }>> {
  if (!performanceReviewsEnabled()) return { ok: false, error: "Módulo no habilitado" };
  const d = input;
  const objective = d?.objective?.trim() ?? "";
  if (!isUuid(d?.organizationId) || !isUuid(d?.subjectId)) return { ok: false, error: "Datos inválidos" };
  if (d.id != null && !isUuid(d.id)) return { ok: false, error: "Plan inválido" };
  if (d.cycleId != null && !isUuid(d.cycleId)) return { ok: false, error: "Ciclo inválido" };
  if (objective.length < 3 || objective.length > 300) return { ok: false, error: "El objetivo debe tener entre 3 y 300 caracteres" };
  if (d.dueOn != null && !DATE.test(d.dueOn)) return { ok: false, error: "Fecha inválida" };
  if (!Array.isArray(d.keyResults) || d.keyResults.length < 1 || d.keyResults.length > 5)
    return { ok: false, error: "Agrega entre 1 y 5 resultados clave" };
  for (const k of d.keyResults) {
    const desc = k.description?.trim() ?? "";
    if (desc.length < 3 || desc.length > 300) return { ok: false, error: "Cada resultado clave necesita una descripción (3–300)" };
    if (!isNum(k.target_value)) return { ok: false, error: "Cada resultado clave necesita una meta numérica" };
    if (k.competency_key != null && !KEY.test(k.competency_key)) return { ok: false, error: "Competencia inválida" };
    if (k.id != null && !isUuid(k.id)) return { ok: false, error: "Resultado clave inválido" };
  }

  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc("perf_upsert_plan", {
    p_org: d.organizationId,
    p_subject: d.subjectId,
    p_objective: objective,
    p_key_results: d.keyResults,
    p_cycle: d.cycleId ?? null,
    p_due: d.dueOn ?? null,
    p_state: d.state ?? "draft",
    p_target_position: d.targetPositionKey ?? null,
    p_id: d.id ?? null,
  });
  if (error) return fail(error);
  revalidatePath(`/desempeno/planes/${d.subjectId}`);
  return { ok: true, data: { planId: data as string } };
}

// Postgres numeric llega como string desde PostgREST
function numify(r: Record<string, unknown>): GapRow {
  const n = (v: unknown) => (v == null ? null : Number(v));
  return {
    competency_key: String(r.competency_key),
    weight: r.weight as GapRow["weight"],
    required_level: Number(r.required_level),
    self_score: n(r.self_score),
    manager_score: n(r.manager_score),
    peer_score: n(r.peer_score),
    peer_count: Number(r.peer_count ?? 0),
    current_level: n(r.current_level),
    gap: n(r.gap),
  };
}
