"use server";

import { revalidatePath } from "next/cache";
import { performanceReviewsEnabled } from "../../../lib/perf/feature";
import { createServerSupabase } from "../../../lib/supabase-server";
import type { ActionResult } from "../../../lib/perf/types";

// Validation is light here; Postgres RPCs enforce admin, seats, 12-minimum, capacity and credits.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const isUuid = (v: unknown): v is string => typeof v === "string" && UUID.test(v);

const MESSAGES: Record<string, string> = {
  PERF360_FORBIDDEN: "Solo administradores con acceso a evaluaciones pueden gestionar ciclos 360°.",
  PERF360_BAD_INPUT: "Revisa el nombre y las fechas del ciclo.",
  PERF360_CYCLE_NOT_DRAFT_360: "Este ciclo ya no está en borrador.",
  PERF360_OVER_100_REQUIRES_MULTIPLE_CYCLES: "Un ciclo admite hasta 100 personas evaluadas. Divide el grupo en varios ciclos.",
  PERF360_SUBJECT_WITHOUT_SEAT: "Hay personas sin licencia activa de evaluaciones en el grupo.",
  PERF360_GROUP_MIN_12: "Un ciclo 360° necesita al menos 12 personas evaluadas con licencia activa.",
  PERF360_CREDIT_UNAVAILABLE: "El ciclo 360° disponible elegido ya no está disponible.",
  PERF360_CREDIT_PERIOD_MISMATCH: "El ciclo 360° disponible corresponde a otro año.",
  PERF360_CREDIT_CAPACITY_EXCEEDED: "El grupo supera la capacidad del paquete elegido.",
};
function fail(e: unknown): { ok: false; error: string } {
  const msg = (e as { message?: string })?.message ?? "";
  const code = Object.keys(MESSAGES).find((k) => msg.includes(k));
  return { ok: false, error: code ? MESSAGES[code] : "No se pudo completar la operación." };
}

export async function create360DraftCycle(input: {
  organizationId: string; name: string; startsOn: string; endsOn: string;
}): Promise<ActionResult<{ cycleId: string }>> {
  if (!performanceReviewsEnabled()) return { ok: false, error: "Módulo no habilitado" };
  const name = input?.name?.trim() ?? "";
  if (!isUuid(input?.organizationId) || name.length < 2 || name.length > 120 ||
      !DATE.test(input?.startsOn) || !DATE.test(input?.endsOn) || input.endsOn < input.startsOn)
    return { ok: false, error: MESSAGES.PERF360_BAD_INPUT };
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc("perf_360_create_draft_cycle", {
    p_org: input.organizationId, p_name: name, p_starts: input.startsOn, p_ends: input.endsOn,
  });
  if (error) return fail(error);
  revalidatePath("/desempeno/360");
  return { ok: true, data: { cycleId: data as string } };
}

export async function save360Roster(cycleId: string, subjectIds: string[]): Promise<ActionResult<{ count: number }>> {
  if (!performanceReviewsEnabled()) return { ok: false, error: "Módulo no habilitado" };
  if (!isUuid(cycleId) || !Array.isArray(subjectIds) || subjectIds.length > 100 || !subjectIds.every(isUuid))
    return { ok: false, error: MESSAGES.PERF360_OVER_100_REQUIRES_MULTIPLE_CYCLES };
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc("perf_360_set_roster", { p_cycle: cycleId, p_subjects: subjectIds });
  if (error) return fail(error);
  revalidatePath("/desempeno/360");
  return { ok: true, data: { count: Number(data) } };
}

export async function open360Cycle(cycleId: string, creditId: string): Promise<ActionResult> {
  if (!performanceReviewsEnabled()) return { ok: false, error: "Módulo no habilitado" };
  if (!isUuid(cycleId) || !isUuid(creditId)) return { ok: false, error: MESSAGES.PERF360_CREDIT_UNAVAILABLE };
  const supabase = await createServerSupabase();
  const { error } = await supabase.rpc("perf_360_open_cycle", { p_cycle: cycleId, p_credit: creditId });
  if (error) return fail(error);
  revalidatePath("/desempeno/360");
  revalidatePath("/desempeno");
  return { ok: true, data: undefined };
}

const GUEST_TYPES = ["client", "vendor", "consultant", "partner", "other"];
const FEEDBACK_MESSAGES: Record<string, string> = {
  FEEDBACK_ONLY_IN_360_GROUP_CYCLE: "Solo se invita a personas externas dentro de un ciclo 360° de equipo y para personas del grupo.",
  FEEDBACK_CYCLE_CLOSED: "El ciclo no está abierto en este momento.",
  FEEDBACK_FORBIDDEN: "Solo administradores con acceso a evaluaciones pueden invitar.",
  FEEDBACK_BAD_INPUT: "Revisa el correo, el tipo y la vigencia (1 a 14 días).",
  FEEDBACK_INVITE_LIMIT: "El ciclo alcanzó el máximo de 500 invitaciones externas.",
  FEEDBACK_INVITE_INVALID: "La invitación ya no está disponible.",
  FEEDBACK_BAD_RESPONSE: "Califica los cuatro aspectos del 1 al 5.",
  duplicate: "Esa persona externa ya tiene una invitación para esta persona evaluada.",
};
function feedbackFail(e: unknown): { ok: false; error: string } {
  const msg = (e as { message?: string; code?: string })?.message ?? "";
  if ((e as { code?: string })?.code === "23505") return { ok: false, error: FEEDBACK_MESSAGES.duplicate };
  const code = Object.keys(FEEDBACK_MESSAGES).find(k => msg.includes(k));
  return { ok: false, error: code ? FEEDBACK_MESSAGES[code] : "No se pudo completar la operación." };
}

// The bearer token is returned ONCE so the admin can share the private link; the DB keeps only its hash.
export async function inviteExternalReviewer(input: { cycleId: string; subjectId: string; email: string; guestType: string; validDays: number }): Promise<ActionResult<{ token: string }>> {
  if (!performanceReviewsEnabled()) return { ok: false, error: "Módulo no habilitado" };
  if (!isUuid(input?.cycleId) || !isUuid(input?.subjectId) || !GUEST_TYPES.includes(input.guestType)
      || !Number.isInteger(input.validDays) || input.validDays < 1 || input.validDays > 14)
    return { ok: false, error: FEEDBACK_MESSAGES.FEEDBACK_BAD_INPUT };
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc("perf_external_invite_create", {
    p_cycle: input.cycleId, p_subject: input.subjectId, p_email: input.email, p_guest_type: input.guestType, p_valid_days: input.validDays,
  });
  if (error) return feedbackFail(error);
  revalidatePath("/desempeno/360");
  return { ok: true, data: { token: (data as { token: string }).token } };
}

export async function revokeExternalInvitation(invitationId: string): Promise<ActionResult> {
  if (!performanceReviewsEnabled()) return { ok: false, error: "Módulo no habilitado" };
  if (!isUuid(invitationId)) return { ok: false, error: FEEDBACK_MESSAGES.FEEDBACK_INVITE_INVALID };
  const supabase = await createServerSupabase();
  const { error } = await supabase.rpc("perf_external_invite_revoke", { p_invitation: invitationId });
  if (error) return feedbackFail(error);
  revalidatePath("/desempeno/360");
  return { ok: true, data: undefined };
}

// Guest side: no account, bearer token only.
export async function submitExternalFeedback(token: string, scores: Record<string, number>, comment: string): Promise<ActionResult> {
  if (!performanceReviewsEnabled()) return { ok: false, error: "Módulo no habilitado" };
  const keys = ["communication", "collaboration", "delivery", "professionalism"];
  if (!/^[a-f0-9]{64}$/.test(token) || Object.keys(scores ?? {}).length !== 4
      || !keys.every(k => Number.isInteger(scores[k]) && scores[k] >= 1 && scores[k] <= 5) || (comment ?? "").length > 1000)
    return { ok: false, error: FEEDBACK_MESSAGES.FEEDBACK_BAD_RESPONSE };
  const supabase = await createServerSupabase();
  const { error } = await supabase.rpc("perf_external_submit", { p_token: token, p_scores: scores, p_comment: comment || null });
  if (error) return feedbackFail(error);
  return { ok: true, data: undefined };
}
