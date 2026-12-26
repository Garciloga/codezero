"use server";

import { revalidatePath } from "next/cache";
import { externalFeedbackEnabled } from "../../../lib/perf/feature";
import { createServerSupabase } from "../../../lib/supabase-server";
import { sendGuestInvitation, type GuestMail } from "../../../lib/perf/external-mail-server";

// Authorization, contract (performance_reviews) and tenant checks live in the
// SECURITY DEFINER RPCs (20261118183000); these actions only shape input.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const GUEST_TYPES = ["client", "vendor", "consultant", "partner", "other"] as const;
export type GuestType = (typeof GUEST_TYPES)[number];
type Result<T = undefined> = { ok: true; data: T } | { ok: false; error: string };

const MESSAGES: Record<string, string> = {
  FEEDBACK_FORBIDDEN: "No tienes permiso para invitar en este ciclo.",
  FEEDBACK_CYCLE_CLOSED: "El ciclo no está abierto.",
  FEEDBACK_BAD_INPUT: "Revisa el correo, el tipo de invitado y la vigencia.",
  FEEDBACK_INVITE_LIMIT: "El ciclo alcanzó el máximo de invitaciones.",
  FEEDBACK_MODE_NOT_ALLOWED: "Este ciclo no admite evaluadores externos.",
  FEEDBACK_NOT_PARTICIPANT: "La persona no participa en este ciclo.",
  FEEDBACK_INTERNAL_EMAIL: "Ese correo pertenece a alguien de la empresa; usa una evaluación interna.",
  FEEDBACK_RENEW_LIMIT: "Esta invitación ya se renovó el máximo de veces.",
  FEEDBACK_INVITE_INVALID: "La invitación ya no está pendiente.",
  FEEDBACK_FORM_IN_USE: "El formulario ya tiene respuestas; crea uno nuevo.",
};
function fail(e: unknown): { ok: false; error: string } {
  const raw = (e as { message?: string; code?: string })?.message ?? "";
  const key = Object.keys(MESSAGES).find(k => raw.includes(k));
  if (key) return { ok: false, error: MESSAGES[key] };
  if ((e as { code?: string })?.code === "23505") return { ok: false, error: "Esa persona ya tiene una invitación para este colaborador." };
  return { ok: false, error: "No se pudo completar la acción." };
}

type Issued = GuestMail & { expiresInDays?: number };
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
function validInvite(i: { cycleId: string; subjectId: string; guestType: string; validDays: number; formId?: string | null }) {
  return UUID.test(i?.cycleId ?? "") && UUID.test(i?.subjectId ?? "") && GUEST_TYPES.includes(i.guestType as GuestType) &&
    Number.isInteger(i.validDays) && i.validDays >= 1 && i.validDays <= 30 && (i.formId == null || UUID.test(i.formId));
}

/** Invitación individual: se envía por correo; si el correo no está configurado se devuelve el enlace una sola vez. */
export async function createGuestInvitation(input: {
  cycleId: string; subjectId: string; email: string; guestType: string; validDays: number; formId?: string | null;
}): Promise<Result<{ token: string | null; expiresInDays: number; emailed: boolean }>> {
  if (!externalFeedbackEnabled()) return { ok: false, error: "Función no habilitada" };
  const email = input?.email?.trim() ?? "";
  if (!validInvite(input) || !EMAIL.test(email) || email.length > 254) return { ok: false, error: MESSAGES.FEEDBACK_BAD_INPUT };
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc("perf_external_invite_issue", {
    p_cycle: input.cycleId, p_subject: input.subjectId, p_email: email, p_guest_type: input.guestType,
    p_valid_days: input.validDays, p_form: input.formId ?? null, p_batch: null,
  });
  if (error) return fail(error);
  const row = data as Issued | null;
  if (!row?.token) return { ok: false, error: "No se pudo crear la invitación." };
  const mail = await sendGuestInvitation(row, "invite");
  revalidatePath("/desempeno/externos");
  // El token solo vuelve al navegador si no se pudo enviar por correo.
  return { ok: true, data: { token: mail === "queued" ? null : row.token, expiresInDays: input.validDays, emailed: mail === "queued" } };
}

/** Invitaciones masivas: una línea por correo; cada invitación se valida y envía por separado. */
export async function createGuestInvitationsBulk(input: {
  cycleId: string; subjectId: string; emails: string; guestType: string; validDays: number; formId?: string | null;
}): Promise<Result<{ sent: number; failed: { email: string; error: string }[]; manualLinks: { email: string; link: string }[] }>> {
  if (!externalFeedbackEnabled()) return { ok: false, error: "Función no habilitada" };
  const list = [...new Set((input?.emails ?? "").split(/[\s,;]+/).map(e => e.trim().toLowerCase()).filter(Boolean))];
  if (!validInvite(input) || !list.length || list.length > 100) return { ok: false, error: "Agrega entre 1 y 100 correos." };
  const supabase = await createServerSupabase();
  const batch = crypto.randomUUID();
  const out = { sent: 0, failed: [] as { email: string; error: string }[], manualLinks: [] as { email: string; link: string }[] };
  for (const email of list) {
    if (!EMAIL.test(email)) { out.failed.push({ email, error: MESSAGES.FEEDBACK_BAD_INPUT }); continue; }
    const { data, error } = await supabase.rpc("perf_external_invite_issue", {
      p_cycle: input.cycleId, p_subject: input.subjectId, p_email: email, p_guest_type: input.guestType,
      p_valid_days: input.validDays, p_form: input.formId ?? null, p_batch: batch,
    });
    if (error || !(data as Issued | null)?.token) { out.failed.push({ email, error: error ? fail(error).error : "No se pudo crear la invitación." }); continue; }
    const row = data as Issued;
    if (await sendGuestInvitation(row, "invite") === "queued") out.sent++;
    else out.manualLinks.push({ email, link: `/retro/${row.token}` });
  }
  revalidatePath("/desempeno/externos");
  return { ok: true, data: out };
}

/** Reenvío seguro: genera un token nuevo (el anterior deja de funcionar) y nueva vigencia. */
export async function renewGuestInvitation(invitationId: string, validDays: number):
  Promise<Result<{ emailed: boolean; token: string | null }>> {
  if (!externalFeedbackEnabled()) return { ok: false, error: "Función no habilitada" };
  if (!UUID.test(invitationId ?? "") || !Number.isInteger(validDays) || validDays < 1 || validDays > 30) return { ok: false, error: "Invitación inválida" };
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc("perf_external_invite_renew", { p_invitation: invitationId, p_valid_days: validDays });
  if (error) return fail(error);
  const row = data as Issued;
  const mail = await sendGuestInvitation(row, "renew");
  revalidatePath("/desempeno/externos");
  return { ok: true, data: { emailed: mail === "queued", token: mail === "queued" ? null : row.token } };
}

/** Evaluación externa esporádica autorizada (fuera de un ciclo): abre un ciclo puntual para una persona. */
export async function openAdhocExternal(input: { organizationId: string; subjectId: string; name: string; days: number }):
  Promise<Result<{ cycleId: string }>> {
  if (!externalFeedbackEnabled()) return { ok: false, error: "Función no habilitada" };
  const name = input?.name?.trim() ?? "";
  if (!UUID.test(input?.organizationId ?? "") || !UUID.test(input?.subjectId ?? "") || name.length < 2 || name.length > 120 ||
      !Number.isInteger(input.days) || input.days < 1 || input.days > 60) return { ok: false, error: MESSAGES.FEEDBACK_BAD_INPUT };
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc("perf_external_adhoc_open", { p_org: input.organizationId, p_subject: input.subjectId, p_name: name, p_days: input.days });
  if (error) return fail(error);
  revalidatePath("/desempeno/externos");
  return { ok: true, data: { cycleId: data as string } };
}

/** Formularios configurables: 3 a 8 preguntas, escala 1–5. */
export async function saveGuestForm(input: { organizationId: string; name: string; questions: string[]; id?: string | null }):
  Promise<Result<{ formId: string }>> {
  if (!externalFeedbackEnabled()) return { ok: false, error: "Función no habilitada" };
  const name = input?.name?.trim() ?? "";
  const labels = (input?.questions ?? []).map(q => q.trim()).filter(Boolean);
  if (!UUID.test(input?.organizationId ?? "") || (input.id != null && !UUID.test(input.id)) || name.length < 2 || name.length > 120 ||
      labels.length < 3 || labels.length > 8 || labels.some(l => l.length < 3 || l.length > 160))
    return { ok: false, error: "El formulario necesita nombre y entre 3 y 8 preguntas." };
  const questions = labels.map((label, i) => ({ key: "q_" + String.fromCharCode(97 + i), label }));
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc("perf_external_form_save", { p_org: input.organizationId, p_name: name, p_questions: questions, p_id: input.id ?? null });
  if (error) return fail(error);
  revalidatePath("/desempeno/externos");
  return { ok: true, data: { formId: data as string } };
}

export async function revokeGuestInvitation(invitationId: string): Promise<Result> {
  if (!externalFeedbackEnabled()) return { ok: false, error: "Función no habilitada" };
  if (!UUID.test(invitationId ?? "")) return { ok: false, error: "Invitación inválida" };
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc("perf_external_invite_revoke", { p_invitation: invitationId });
  if (error) return fail(error);
  if (data !== true) return { ok: false, error: "La invitación ya no estaba pendiente." };
  revalidatePath("/desempeno/externos");
  return { ok: true, data: undefined };
}
