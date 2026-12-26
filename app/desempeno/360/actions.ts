"use server";

import { revalidatePath } from "next/cache";
import { performanceReviewsEnabled } from "../../../lib/perf/feature";
import { createServerSupabase } from "../../../lib/supabase-server";
import type { ActionResult } from "../../../lib/perf/types";
import { REVIEW_MODES, normalizeWeights, type ReviewMode, type CycleWeights } from "../../../lib/perf/modes";

// Las reglas de negocio (modalidad, congelación, licencias, créditos, auditoría) viven en
// las RPC SECURITY DEFINER de 20261209100000_perf_modality_engine.sql; aquí solo se valida forma.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const KEY = /^[a-z_]{2,60}$/;
const isUuid = (v: unknown): v is string => typeof v === "string" && UUID.test(v);
const fail = (e: unknown): { ok: false; error: string } =>
  ({ ok: false, error: ((e as { message?: string })?.message ?? "No se pudo completar la acción.").replace(/^perf:\s*/, "") });
const off = { ok: false as const, error: "Módulo no habilitado" };

function refresh(cycleId?: string) {
  revalidatePath("/desempeno");
  revalidatePath("/desempeno/360");
  if (cycleId) revalidatePath(`/desempeno/360/${cycleId}`);
}

export async function saveCycle(input: {
  id?: string | null; organizationId: string; name: string; mode: ReviewMode; startsOn: string; endsOn: string;
  weights: CycleWeights; externalEnabled: boolean; reminderEveryDays: number; description?: string;
}): Promise<ActionResult<{ cycleId: string }>> {
  if (!performanceReviewsEnabled()) return off;
  const name = input?.name?.trim() ?? "";
  if (!isUuid(input?.organizationId) || (input.id != null && !isUuid(input.id)) || !REVIEW_MODES.includes(input.mode) ||
      name.length < 2 || name.length > 120 || !DATE.test(input.startsOn) || !DATE.test(input.endsOn) || input.endsOn < input.startsOn ||
      !Number.isInteger(input.reminderEveryDays) || input.reminderEveryDays < 1 || input.reminderEveryDays > 14 ||
      (input.description?.length ?? 0) > 1000)
    return { ok: false, error: "Revisa los datos del ciclo" };
  const weights = normalizeWeights(input.mode, input.weights);
  if (!weights.ok) return { ok: false, error: weights.error };
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc("perf_cycle_save", {
    p_org: input.organizationId, p_name: name, p_mode: input.mode, p_starts: input.startsOn, p_ends: input.endsOn,
    p_weights: weights.data, p_external: input.mode === "360" && !!input.externalEnabled,
    p_reminder_days: input.reminderEveryDays, p_description: input.description?.trim() || null, p_id: input.id ?? null,
  });
  if (error) return fail(error);
  refresh(data as string);
  return { ok: true, data: { cycleId: data as string } };
}

export async function addParticipants(cycleId: string, scope: "users" | "team" | "department" | "position" | "all", ids: string[]):
  Promise<ActionResult<{ added: number }>> {
  if (!performanceReviewsEnabled()) return off;
  if (!isUuid(cycleId) || !["users", "team", "department", "position", "all"].includes(scope) || !Array.isArray(ids) || ids.length > 500)
    return { ok: false, error: "Selección inválida" };
  const isPosition = scope === "position";
  if (scope !== "all" && (!ids.length || !ids.every(v => isPosition ? KEY.test(v) : isUuid(v)))) return { ok: false, error: "Selecciona al menos un elemento" };
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc("perf_cycle_add_participants", {
    p_cycle: cycleId, p_scope: scope, p_ids: isPosition ? [] : ids, p_keys: isPosition ? ids : [],
  });
  if (error) return fail(error);
  refresh(cycleId);
  return { ok: true, data: { added: Number(data ?? 0) } };
}

export async function removeParticipant(cycleId: string, subjectId: string): Promise<ActionResult> {
  if (!performanceReviewsEnabled()) return off;
  if (!isUuid(cycleId) || !isUuid(subjectId)) return { ok: false, error: "Datos inválidos" };
  const supabase = await createServerSupabase();
  const { error } = await supabase.rpc("perf_cycle_remove_participant", { p_cycle: cycleId, p_subject: subjectId });
  if (error) return fail(error);
  refresh(cycleId);
  return { ok: true, data: undefined };
}

export async function autoAssign(cycleId: string): Promise<ActionResult<{ created: number; withoutLeader: number }>> {
  if (!performanceReviewsEnabled()) return off;
  if (!isUuid(cycleId)) return { ok: false, error: "Ciclo inválido" };
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc("perf_cycle_auto_assign", { p_cycle: cycleId });
  if (error) return fail(error);
  refresh(cycleId);
  const d = (data ?? {}) as { created?: number; withoutLeader?: number };
  return { ok: true, data: { created: Number(d.created ?? 0), withoutLeader: Number(d.withoutLeader ?? 0) } };
}

export async function assignReviewer(cycleId: string, subjectIds: string[], reviewerId: string, kind: "manager" | "peer" | "direct_report"):
  Promise<ActionResult<{ assigned: number }>> {
  if (!performanceReviewsEnabled()) return off;
  if (!isUuid(cycleId) || !isUuid(reviewerId) || !["manager", "peer", "direct_report"].includes(kind) ||
      !Array.isArray(subjectIds) || !subjectIds.length || subjectIds.length > 200 || !subjectIds.every(isUuid))
    return { ok: false, error: "Selecciona evaluador y colaboradores" };
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc("perf_cycle_assign", { p_cycle: cycleId, p_subjects: subjectIds, p_reviewer: reviewerId, p_kind: kind });
  if (error) return fail(error);
  refresh(cycleId);
  return { ok: true, data: { assigned: Number(data ?? 0) } };
}

export async function unassign(cycleId: string, assignmentId: string): Promise<ActionResult> {
  if (!performanceReviewsEnabled()) return off;
  if (!isUuid(cycleId) || !isUuid(assignmentId)) return { ok: false, error: "Asignación inválida" };
  const supabase = await createServerSupabase();
  const { error } = await supabase.rpc("perf_cycle_unassign", { p_assignment: assignmentId });
  if (error) return fail(error);
  refresh(cycleId);
  return { ok: true, data: undefined };
}

export async function publishCycle(cycleId: string): Promise<ActionResult<{ participants: number }>> {
  if (!performanceReviewsEnabled()) return off;
  if (!isUuid(cycleId)) return { ok: false, error: "Ciclo inválido" };
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc("perf_cycle_publish", { p_cycle: cycleId });
  if (error) return fail(error);
  refresh(cycleId);
  return { ok: true, data: { participants: Number((data as { participants?: number })?.participants ?? 0) } };
}

export async function withdrawParticipant(cycleId: string, subjectId: string, reason: "departure" | "position_change" | "excluded" | "other"):
  Promise<ActionResult> {
  if (!performanceReviewsEnabled()) return off;
  if (!isUuid(cycleId) || !isUuid(subjectId) || !["departure", "position_change", "excluded", "other"].includes(reason))
    return { ok: false, error: "Datos inválidos" };
  const supabase = await createServerSupabase();
  const { error } = await supabase.rpc("perf_cycle_withdraw_participant", { p_cycle: cycleId, p_subject: subjectId, p_reason: reason, p_new_position: null });
  if (error) return fail(error);
  refresh(cycleId);
  return { ok: true, data: undefined };
}

export async function setCycleState(cycleId: string, state: "open" | "closed" | "archived" | "deleted"): Promise<ActionResult> {
  if (!performanceReviewsEnabled()) return off;
  if (!isUuid(cycleId) || !["open", "closed", "archived", "deleted"].includes(state)) return { ok: false, error: "Estado inválido" };
  const supabase = await createServerSupabase();
  const { error } = await supabase.rpc("perf_cycle_set_state", { p_cycle: cycleId, p_state: state });
  if (error) return fail(error);
  refresh(cycleId);
  return { ok: true, data: undefined };
}
