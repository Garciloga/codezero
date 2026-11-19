"use server";

import { revalidatePath } from "next/cache";
import { externalFeedbackEnabled } from "../../../lib/perf/feature";
import { createServerSupabase } from "../../../lib/supabase-server";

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
};
function fail(e: unknown): { ok: false; error: string } {
  const raw = (e as { message?: string; code?: string })?.message ?? "";
  const key = Object.keys(MESSAGES).find(k => raw.includes(k));
  if (key) return { ok: false, error: MESSAGES[key] };
  if ((e as { code?: string })?.code === "23505") return { ok: false, error: "Esa persona ya tiene una invitación para este colaborador." };
  return { ok: false, error: "No se pudo completar la acción." };
}

export async function createGuestInvitation(input: {
  cycleId: string; subjectId: string; email: string; guestType: string; validDays: number;
}): Promise<Result<{ token: string; expiresInDays: number }>> {
  if (!externalFeedbackEnabled()) return { ok: false, error: "Función no habilitada" };
  const email = input?.email?.trim() ?? "";
  if (!UUID.test(input?.cycleId ?? "") || !UUID.test(input?.subjectId ?? "") ||
      email.length < 5 || email.length > 254 || !GUEST_TYPES.includes(input.guestType as GuestType) ||
      !Number.isInteger(input.validDays) || input.validDays < 1 || input.validDays > 14)
    return { ok: false, error: MESSAGES.FEEDBACK_BAD_INPUT };
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc("perf_external_invite_create", {
    p_cycle: input.cycleId, p_subject: input.subjectId, p_email: email,
    p_guest_type: input.guestType, p_valid_days: input.validDays,
  });
  if (error) return fail(error);
  const row = data as { token?: string; expiresInDays?: number } | null;
  if (!row?.token) return { ok: false, error: "No se pudo crear la invitación." };
  revalidatePath("/desempeno/externos");
  // The bearer token is returned once to the admin; only its SHA-256 is stored.
  return { ok: true, data: { token: row.token, expiresInDays: row.expiresInDays ?? input.validDays } };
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
