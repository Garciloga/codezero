"use server";
/** Candidate portal actions (bearer token from the private consent link; no account, no seat). */
import { createHash } from "node:crypto";
import { revalidatePath } from "next/cache";
import { consumeRateLimit } from "../../../lib/rate-limit";
import { screeningEnabled, TOKEN_RE, UUID_RE } from "../../../lib/screening/feature";
import { screeningError } from "../../../lib/screening/errors";
import { DECLARATION_FIELDS, PRIVACY_KINDS } from "../../../lib/screening/model";
import { createServerSupabase } from "../../../lib/supabase-server";
import type { FormResult } from "../../screening/ui";

const v = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();

async function guarded(fd: FormData, fn: string, params: (token: string) => Record<string, unknown>, okMsg: string): Promise<FormResult> {
  if (!screeningEnabled()) return { ok: false, error: "Función no habilitada." };
  const token = v(fd, "token");
  if (!TOKEN_RE.test(token)) return { ok: false, error: "El enlace venció o ya no está disponible." };
  try {
    const rl = await consumeRateLimit("screening-candidate:" + createHash("sha256").update(token).digest("hex").slice(0, 24), 60, 3600);
    if (!rl.allowed) return { ok: false, error: "Demasiadas solicitudes. Intenta más tarde." };
  } catch { return { ok: false, error: "No se pudo completar la acción." }; }
  const supabase = await createServerSupabase();
  const { error } = await supabase.rpc(fn, params(token));
  if (error) return { ok: false, error: screeningError(error) };
  revalidatePath(`/consentimiento/${token}`);
  return { ok: true, message: okMsg };
}

export async function candidateDeclarationAction(fd: FormData): Promise<FormResult> {
  const kind = v(fd, "kind");
  if (!DECLARATION_FIELDS[kind]) return { ok: false, error: "Revisa la información capturada." };
  const data: Record<string, string> = {};
  for (const f of DECLARATION_FIELDS[kind]) { const x = v(fd, f.key); if (x) data[f.key] = x.slice(0, 600); }
  if (!Object.keys(data).length) return { ok: false, error: "Revisa la información capturada." };
  const id = v(fd, "declarationId");
  return guarded(fd, "screening_candidate_declaration", token => ({ p_token: token, p_id: UUID_RE.test(id) ? id : null, p_kind: kind, p: data }), "Información guardada.");
}
export async function candidateWithdrawDeclarationAction(fd: FormData): Promise<FormResult> {
  const id = v(fd, "declarationId");
  if (!UUID_RE.test(id)) return { ok: false, error: "Solicitud no válida." };
  return guarded(fd, "screening_candidate_withdraw_declaration", token => ({ p_token: token, p_id: id }), "Registro retirado.");
}
export async function candidateClarificationAction(fd: FormData): Promise<FormResult> {
  const id = v(fd, "clarificationId");
  return guarded(fd, "screening_candidate_clarification", token => ({ p_token: token, p_id: UUID_RE.test(id) ? id : null, p_text: v(fd, "text") }),
    UUID_RE.test(id) ? "Respuesta enviada." : "Solicitud de corrección enviada al equipo investigador.");
}
export async function candidatePrivacyAction(fd: FormData): Promise<FormResult> {
  const kind = v(fd, "kind");
  if (!(PRIVACY_KINDS as readonly string[]).includes(kind)) return { ok: false, error: "Solicitud no válida." };
  return guarded(fd, "screening_candidate_privacy_request", token => ({ p_token: token, p_kind: kind, p_detail: v(fd, "detail") }), "Solicitud registrada. La empresa responsable debe atenderla en los plazos de la ley aplicable.");
}
