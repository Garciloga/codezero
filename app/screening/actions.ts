"use server";

import { revalidatePath } from "next/cache";
import { createServerSupabase } from "../../lib/supabase-server";
import { screeningBackgroundEnabled, screeningError } from "../../lib/screening/feature";

type Result<T = undefined> = { ok: true; data: T } | { ok: false; error: string };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TOKEN = /^[a-f0-9]{64}$/;
const CHECKS = ["identity","curp","nss","imss_weeks","employment","references","education","professional_license","certifications","work_authorization","declared_address","clarifications"];
const STATES = ["not_started","awaiting_candidate","in_review","verified","inconclusive","disputed","not_applicable"];
const SOURCES = ["candidate_document","official_portal","reference_contact","professional_record","interview","other"];
const off = { ok: false as const, error: "Módulo no habilitado" };

// Returns the consent token ONCE so the operator can share the private link; the DB keeps only its hash.
export async function createScreeningCase(input: { organizationId: string; candidateName: string; candidateEmail: string; roleName: string }): Promise<Result<{ caseId: string; consentToken: string }>> {
  if (!screeningBackgroundEnabled()) return off;
  if (!UUID.test(input?.organizationId ?? "")) return { ok: false, error: screeningError("SCREENING_INVALID_CANDIDATE") };
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc("screening_case_create", {
    p_org: input.organizationId, p_candidate_name: input.candidateName, p_candidate_email: input.candidateEmail, p_role: input.roleName,
  });
  if (error) return { ok: false, error: screeningError(error) };
  revalidatePath("/screening");
  const d = data as { caseId: string; consentToken: string };
  return { ok: true, data: { caseId: d.caseId, consentToken: d.consentToken } };
}

export async function updateScreeningCheck(input: { caseId: string; type: string; state: string; source: string | null; summary: string }): Promise<Result> {
  if (!screeningBackgroundEnabled()) return off;
  if (!UUID.test(input?.caseId ?? "") || !CHECKS.includes(input.type) || !STATES.includes(input.state)
      || (input.source !== null && !SOURCES.includes(input.source)) || (input.summary ?? "").length > 400)
    return { ok: false, error: screeningError("SCREENING_INVALID_CHECK") };
  const supabase = await createServerSupabase();
  const { error } = await supabase.rpc("screening_check_update", {
    p_case: input.caseId, p_type: input.type, p_state: input.state, p_source: input.source, p_summary: input.summary || null,
  });
  if (error) return { ok: false, error: screeningError(error) };
  revalidatePath(`/screening/${input.caseId}`);
  return { ok: true, data: undefined };
}

export async function finalizeScreeningCase(caseId: string): Promise<Result> {
  if (!screeningBackgroundEnabled()) return off;
  if (!UUID.test(caseId)) return { ok: false, error: screeningError("SCREENING_FORBIDDEN") };
  const supabase = await createServerSupabase();
  const { error } = await supabase.rpc("screening_case_finalize", { p_case: caseId });
  if (error) return { ok: false, error: screeningError(error) };
  revalidatePath(`/screening/${caseId}`);
  return { ok: true, data: undefined };
}

// Candidate side: bearer token only, no account needed.
export async function candidateConsentDecision(token: string, action: "grant" | "decline" | "withdraw"): Promise<Result> {
  if (!screeningBackgroundEnabled()) return off;
  if (!TOKEN.test(token) || !["grant", "decline", "withdraw"].includes(action)) return { ok: false, error: screeningError("SCREENING_LINK_EXPIRED") };
  const supabase = await createServerSupabase();
  const { error } = await supabase.rpc("screening_candidate_consent", { p_token: token, p_action: action });
  if (error) return { ok: false, error: screeningError(error) };
  return { ok: true, data: undefined };
}
