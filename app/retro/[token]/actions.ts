"use server";

import { externalFeedbackEnabled } from "../../../lib/perf/feature";
import { createServerSupabase } from "../../../lib/supabase-server";

const TOKEN = /^[a-f0-9]{64}$/;
const KEYS = ["communication", "collaboration", "delivery", "professionalism"] as const;
type Scores = Record<(typeof KEYS)[number], number>;

// The RPC validates the token (hash, status, expiry, open cycle) and stores the
// answer once; no identity of the guest is linked to the scores for any reader.
export async function submitGuestFeedback(token: string, scores: Scores, comment: string):
  Promise<{ ok: true } | { ok: false; error: string }> {
  if (!externalFeedbackEnabled()) return { ok: false, error: "Función no habilitada" };
  if (!TOKEN.test(token ?? "") || !KEYS.every(k => Number.isInteger(scores?.[k]) && scores[k] >= 1 && scores[k] <= 5) ||
      Object.keys(scores ?? {}).length !== KEYS.length || (comment ?? "").length > 1000)
    return { ok: false, error: "Responde las cuatro preguntas con una calificación de 1 a 5." };
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc("perf_external_submit", {
    p_token: token, p_scores: scores, p_comment: comment?.trim() ? comment.trim() : null,
  });
  if (error || data !== true) {
    const msg = error?.message ?? "";
    if (msg.includes("FEEDBACK_INVITE_INVALID")) return { ok: false, error: "Este enlace ya se usó, venció o fue revocado." };
    if (msg.includes("FEEDBACK_CYCLE_CLOSED")) return { ok: false, error: "El periodo de evaluación ya cerró." };
    return { ok: false, error: "No se pudo enviar tu respuesta. Intenta de nuevo." };
  }
  return { ok: true };
}
