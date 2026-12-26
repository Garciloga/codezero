"use server";

import { screeningEnabled, TOKEN_RE } from "../../../lib/screening/feature";
import { createServerSupabase } from "../../../lib/supabase-server";

export async function candidateConsent(token: string, action: "grant" | "decline" | "withdraw"):
  Promise<{ ok: true } | { ok: false; error: string }> {
  if (!screeningEnabled()) return { ok: false, error: "Función no habilitada" };
  if (!TOKEN_RE.test(token ?? "") || !["grant", "decline", "withdraw"].includes(action))
    return { ok: false, error: "Enlace inválido." };
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc("screening_candidate_consent", { p_token: token, p_action: action });
  if (error || data !== true) {
    const msg = error?.message ?? "";
    if (msg.includes("SCREENING_LINK_EXPIRED")) return { ok: false, error: "El enlace venció. Pide uno nuevo a la empresa." };
    if (msg.includes("SCREENING_CONSENT_TRANSITION_DENIED")) return { ok: false, error: "Esa acción ya no está disponible para este proceso." };
    return { ok: false, error: "No se pudo registrar tu respuesta. Intenta de nuevo." };
  }
  return { ok: true };
}
