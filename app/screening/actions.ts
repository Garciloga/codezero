"use server";

import { revalidatePath } from "next/cache";
import { createServerSupabase } from "../../lib/supabase-server";
import {
  screeningEnabled, SCREENING_CHECK_STATES, SCREENING_CHECK_TYPES, SCREENING_EVIDENCE_SOURCES, UUID_RE,
} from "../../lib/screening/feature";

// Authorization (active owner/admin of the case's organization), consent and
// state transitions are enforced by the SECURITY DEFINER RPCs (20261118184000).
type Result<T = undefined> = { ok: true; data: T } | { ok: false; error: string };
const MESSAGES: Record<string, string> = {
  SCREENING_FORBIDDEN: "No tienes permiso para este caso.",
  SCREENING_INVALID_CANDIDATE: "Revisa nombre, correo y puesto.",
  SCREENING_CONSENT_REQUIRED: "Se necesita el consentimiento vigente de la persona candidata.",
  SCREENING_INVALID_CHECK: "Para marcar como verificado indica la fuente y un resumen de al menos 10 caracteres.",
  SCREENING_UNKNOWN_CHECK: "Control desconocido.",
  SCREENING_CHECKS_UNRESOLVED: "Para cerrar, la identidad debe estar verificada y ningún control puede quedar pendiente o en disputa.",
};
function fail(e: unknown): { ok: false; error: string } {
  const raw = (e as { message?: string })?.message ?? "";
  const key = Object.keys(MESSAGES).find(k => raw.includes(k));
  return { ok: false, error: key ? MESSAGES[key] : "No se pudo completar la acción." };
}

export async function createScreeningCase(input: { organizationId: string; name: string; email: string; role: string }):
  Promise<Result<{ caseId: string; token: string }>> {
  if (!screeningEnabled()) return { ok: false, error: "Función no habilitada" };
  const name = input?.name?.trim() ?? "", role = input?.role?.trim() ?? "", email = input?.email?.trim() ?? "";
  if (!UUID_RE.test(input?.organizationId ?? "") || name.length < 2 || name.length > 160 ||
      role.length < 2 || role.length > 160 || email.length < 5 || email.length > 254)
    return { ok: false, error: MESSAGES.SCREENING_INVALID_CANDIDATE };
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc("screening_case_create", {
    p_org: input.organizationId, p_candidate_name: name, p_candidate_email: email, p_role: role,
  });
  if (error) return fail(error);
  const row = data as { caseId?: string; consentToken?: string } | null;
  if (!row?.caseId || !row.consentToken) return { ok: false, error: "No se pudo crear el caso." };
  revalidatePath("/screening");
  return { ok: true, data: { caseId: row.caseId, token: row.consentToken } };
}

export async function updateScreeningCheck(input: { caseId: string; type: string; state: string; source: string; summary: string }):
  Promise<Result> {
  if (!screeningEnabled()) return { ok: false, error: "Función no habilitada" };
  const source = input?.source || null, summary = input?.summary?.trim() || null;
  if (!UUID_RE.test(input?.caseId ?? "") ||
      !(SCREENING_CHECK_TYPES as readonly string[]).includes(input.type) ||
      !(SCREENING_CHECK_STATES as readonly string[]).includes(input.state) ||
      (source && !(SCREENING_EVIDENCE_SOURCES as readonly string[]).includes(source)) ||
      (summary?.length ?? 0) > 400)
    return { ok: false, error: MESSAGES.SCREENING_INVALID_CHECK };
  const supabase = await createServerSupabase();
  const { error } = await supabase.rpc("screening_check_update", {
    p_case: input.caseId, p_type: input.type, p_state: input.state, p_source: source, p_summary: summary,
  });
  if (error) return fail(error);
  revalidatePath(`/screening/${input.caseId}`);
  return { ok: true, data: undefined };
}

export async function finalizeScreeningCase(caseId: string): Promise<Result> {
  if (!screeningEnabled()) return { ok: false, error: "Función no habilitada" };
  if (!UUID_RE.test(caseId ?? "")) return { ok: false, error: "Caso inválido" };
  const supabase = await createServerSupabase();
  const { error } = await supabase.rpc("screening_case_finalize", { p_case: caseId });
  if (error) return fail(error);
  revalidatePath(`/screening/${caseId}`);
  revalidatePath("/screening");
  return { ok: true, data: undefined };
}

// D8 mechanism: allowed by the RPC only once the candidate declined or withdrew consent.
// The RPC redacts identity/evidence in the database and returns the private objects to remove.
export async function redactScreeningCase(caseId: string): Promise<Result<{ removedFiles: number }>> {
  if (!screeningEnabled()) return { ok: false, error: "Función no habilitada" };
  if (!UUID_RE.test(caseId ?? "")) return { ok: false, error: "Caso inválido" };
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc("screening_case_redact", { p_case: caseId });
  if (error) {
    if (error.message?.includes("SCREENING_REDACTION_NOT_ALLOWED"))
      return { ok: false, error: "Solo se pueden suprimir datos cuando la persona candidata rechazó o retiró su consentimiento." };
    return fail(error);
  }
  const paths = ((data as { objectPaths?: string[] } | null)?.objectPaths ?? []).filter(p => typeof p === "string");
  if (paths.length) {
    const { createAdminSupabase } = await import("../../lib/admin");
    const { error: removeError } = await createAdminSupabase().storage.from("screening-evidence").remove(paths);
    if (removeError) return { ok: false, error: "Los datos se suprimieron, pero no se pudieron borrar los archivos. Intenta de nuevo." };
  }
  revalidatePath(`/screening/${caseId}`);
  revalidatePath("/screening");
  return { ok: true, data: { removedFiles: paths.length } };
}
