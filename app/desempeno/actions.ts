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

// La creación de ciclos vive en app/desempeno/360/actions.ts (motor de modalidades 90°/180°/360°).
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

// Planes de desarrollo y OKR (ciclo de vida completo; reglas y permisos en las RPC).
export type PlanType = "development" | "improvement" | "career" | "okr";
export async function upsertPlan(input: {
  id?: string;
  organizationId: string;
  subjectId: string;
  cycleId?: string | null;
  objective: string;
  dueOn?: string | null;
  state?: "draft" | "pending_approval" | "active";
  targetPositionKey?: string | null;
  planType?: PlanType;
  ownerId?: string | null;
  description?: string | null;
  reviewId?: string | null;
  keyResults: KeyResultInput[];
}): Promise<ActionResult<{ planId: string }>> {
  if (!performanceReviewsEnabled()) return { ok: false, error: "Módulo no habilitado" };
  const d = input;
  const objective = d?.objective?.trim() ?? "";
  if (!isUuid(d?.organizationId) || !isUuid(d?.subjectId)) return { ok: false, error: "Datos inválidos" };
  if (d.id != null && !isUuid(d.id)) return { ok: false, error: "Plan inválido" };
  if (d.cycleId != null && !isUuid(d.cycleId)) return { ok: false, error: "Ciclo inválido" };
  if (d.ownerId != null && !isUuid(d.ownerId)) return { ok: false, error: "Responsable inválido" };
  if (d.reviewId != null && !isUuid(d.reviewId)) return { ok: false, error: "Evaluación inválida" };
  if (d.planType != null && !["development", "improvement", "career", "okr"].includes(d.planType)) return { ok: false, error: "Tipo de plan inválido" };
  if ((d.description?.length ?? 0) > 2000) return { ok: false, error: "La descripción es demasiado larga" };
  if (objective.length < 3 || objective.length > 300) return { ok: false, error: "El objetivo debe tener entre 3 y 300 caracteres" };
  if (d.dueOn != null && !DATE.test(d.dueOn)) return { ok: false, error: "Fecha inválida" };
  if (!Array.isArray(d.keyResults) || d.keyResults.length < 1 || d.keyResults.length > 8)
    return { ok: false, error: "Agrega entre 1 y 8 resultados clave" };
  for (const k of d.keyResults) {
    const desc = k.description?.trim() ?? "";
    if (desc.length < 3 || desc.length > 300) return { ok: false, error: "Cada resultado clave necesita una descripción (3–300)" };
    if (!isNum(k.target_value)) return { ok: false, error: "Cada resultado clave necesita una meta numérica" };
    if (k.competency_key != null && !KEY.test(k.competency_key)) return { ok: false, error: "Competencia inválida" };
    if (k.id != null && !isUuid(k.id)) return { ok: false, error: "Resultado clave inválido" };
    if (k.due_on != null && !DATE.test(k.due_on)) return { ok: false, error: "Fecha inválida" };
    if (k.owner_id != null && !isUuid(k.owner_id)) return { ok: false, error: "Responsable inválido" };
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
    p_plan_type: d.planType ?? "development",
    p_owner: d.ownerId ?? null,
    p_description: d.description?.trim() || null,
    p_review: d.reviewId ?? null,
  });
  if (error) return fail(error);
  revalidatePath(`/desempeno/planes/${d.subjectId}`);
  revalidatePath("/desempeno/planes");
  return { ok: true, data: { planId: data as string } };
}

export async function checkinKeyResult(subjectId: string, keyResultId: string, value: number, status: string | null, note: string): Promise<ActionResult> {
  if (!performanceReviewsEnabled()) return { ok: false, error: "Módulo no habilitado" };
  if (!isUuid(subjectId) || !isUuid(keyResultId) || !isNum(value) || (status != null && !["on_track", "at_risk", "off_track", "done"].includes(status)) || (note?.length ?? 0) > 1000)
    return { ok: false, error: "Revisa el avance" };
  const supabase = await createServerSupabase();
  const { error } = await supabase.rpc("perf_plan_checkin", { p_kr: keyResultId, p_value: value, p_status: status, p_note: note?.trim() || null });
  if (error) return fail(error);
  revalidatePath(`/desempeno/planes/${subjectId}`);
  return { ok: true, data: undefined };
}

export async function commentPlan(subjectId: string, planId: string, body: string, kind: "comment" | "feedback"): Promise<ActionResult> {
  if (!performanceReviewsEnabled()) return { ok: false, error: "Módulo no habilitado" };
  const text = body?.trim() ?? "";
  if (!isUuid(subjectId) || !isUuid(planId) || text.length < 1 || text.length > 2000 || !["comment", "feedback"].includes(kind))
    return { ok: false, error: "Escribe un comentario (máximo 2000 caracteres)" };
  const supabase = await createServerSupabase();
  const { error } = await supabase.rpc("perf_plan_comment", { p_plan: planId, p_body: text, p_kind: kind });
  if (error) return fail(error);
  revalidatePath(`/desempeno/planes/${subjectId}`);
  return { ok: true, data: undefined };
}

export async function addEvidenceLink(subjectId: string, planId: string, title: string, url: string, keyResultId: string | null): Promise<ActionResult> {
  if (!performanceReviewsEnabled()) return { ok: false, error: "Módulo no habilitado" };
  const t = title?.trim() ?? "", u = url?.trim() ?? "";
  if (!isUuid(subjectId) || !isUuid(planId) || (keyResultId != null && !isUuid(keyResultId)) || t.length < 2 || t.length > 160 ||
      !/^https:\/\/\S+$/.test(u) || u.length > 2000) return { ok: false, error: "Agrega un título y un enlace https válido" };
  const supabase = await createServerSupabase();
  const { error } = await supabase.rpc("perf_plan_add_evidence", { p_plan: planId, p_title: t, p_url: u, p_kr: keyResultId,
    p_storage_path: null, p_content_type: null, p_size: null });
  if (error) return fail(error);
  revalidatePath(`/desempeno/planes/${subjectId}`);
  return { ok: true, data: undefined };
}

export async function transitionPlan(subjectId: string, planId: string,
  action: "submit" | "approve" | "reject" | "complete" | "cancel" | "reopen" | "archive", note: string): Promise<ActionResult> {
  if (!performanceReviewsEnabled()) return { ok: false, error: "Módulo no habilitado" };
  if (!isUuid(subjectId) || !isUuid(planId) || !["submit", "approve", "reject", "complete", "cancel", "reopen", "archive"].includes(action) || (note?.length ?? 0) > 2000)
    return { ok: false, error: "Acción inválida" };
  const supabase = await createServerSupabase();
  const { error } = await supabase.rpc("perf_plan_transition", { p_plan: planId, p_action: action, p_note: note?.trim() || null });
  if (error) return fail(error);
  revalidatePath(`/desempeno/planes/${subjectId}`);
  revalidatePath("/desempeno/planes");
  return { ok: true, data: undefined };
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

// Bloque 8 · Skills Gap → Academia. La RPC valida líder/RR. HH., que la actividad desarrolle la competencia y registra la línea base.
export async function assignLearningFromGap(cycleId: string, subjectId: string, activityId: number, competency: string, due: string, planId: string | null): Promise<ActionResult> {
  if (!performanceReviewsEnabled()) return { ok: false, error: "Módulo no habilitado" };
  if (!isUuid(cycleId) || !isUuid(subjectId) || !Number.isSafeInteger(activityId) || activityId <= 0 || !KEY.test(competency) || !DATE.test(due) || (planId != null && !isUuid(planId)))
    return { ok: false, error: "Revisa la actividad y la fecha límite" };
  const supabase = await createServerSupabase();
  const { error } = await supabase.rpc("perf_assign_learning", { p_cycle: cycleId, p_subject: subjectId, p_activity: activityId, p_competency: competency, p_due: due, p_plan: planId, p_kr: null });
  if (error) return fail(error);
  revalidatePath(`/desempeno/brechas/${cycleId}/${subjectId}`);
  return { ok: true, data: undefined };
}

// Bloque 9 · Prisma: proponer y revisar (decisión humana obligatoria).
export async function proposeCareer(orgId: string, subjectId: string, target: string): Promise<ActionResult<{ id: string }>> {
  if (!performanceReviewsEnabled()) return { ok: false, error: "Módulo no habilitado" };
  if (!isUuid(orgId) || !isUuid(subjectId) || !/^[a-z0-9_-]{2,90}$/.test(target)) return { ok: false, error: "Selecciona un puesto objetivo" };
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc("perf_career_propose", { p_org: orgId, p_subject: subjectId, p_target: target });
  if (error) return fail(error);
  revalidatePath(`/desempeno/carrera/${subjectId}`);
  return { ok: true, data: { id: data as string } };
}

export async function reviewCareer(subjectId: string, recId: string, decision: "accepted" | "rejected", note: string, createPlan: boolean, targetLabel?: string): Promise<ActionResult<{ planId: string | null }>> {
  if (!performanceReviewsEnabled()) return { ok: false, error: "Módulo no habilitado" };
  const text = note?.trim() ?? "";
  if (!isUuid(subjectId) || !isUuid(recId) || !["accepted", "rejected"].includes(decision) || text.length < 3 || text.length > 1000)
    return { ok: false, error: "Registra la decisión y su justificación" };
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc("perf_career_review", { p_rec: recId, p_decision: decision, p_note: text, p_create_plan: decision === "accepted" && createPlan, p_target_label: targetLabel ?? null });
  if (error) return fail(error);
  revalidatePath(`/desempeno/carrera/${subjectId}`);
  revalidatePath(`/desempeno/planes/${subjectId}`);
  return { ok: true, data: { planId: (data as string | null) ?? null } };
}
