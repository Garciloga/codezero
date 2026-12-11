"use server";

import { externalFeedbackEnabled } from "../../../lib/perf/feature";
import { createServerSupabase } from "../../../lib/supabase-server";

const TOKEN = /^[a-f0-9]{64}$/;
type Scores = Record<string, number>;

// The RPC validates the token (hash, status, expiry, open cycle) and stores the
// answer once; no identity of the guest is linked to the scores for any reader.
export async function submitGuestFeedback(token: string, scores: Scores, comment: string):
  Promise<{ ok: true } | { ok: false; error: string }> {
  if (!externalFeedbackEnabled()) return { ok: false, error: "Función no habilitada" };
  // El conjunto exacto de preguntas lo valida la RPC contra el formulario de la invitación.
  const entries = Object.entries(scores ?? {});
  if (!TOKEN.test(token ?? "") || entries.length < 3 || entries.length > 8 ||
      !entries.every(([k, v]) => /^[a-z_]{2,40}$/.test(k) && Number.isInteger(v) && v >= 1 && v <= 5) || (comment ?? "").length > 1000)
    return { ok: false, error: "Responde todas las preguntas con una calificación de 1 a 5." };
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc("perf_external_submit", {
    p_token: token, p_scores: scores, p_comment: comment?.trim() ? comment.trim() : null,
  });
  if (error || data !== true) {
    const msg = error?.message ?? "";
    if (msg.includes("FEEDBACK_INVITE_INVALID")) return { ok: false, error: "Este enlace ya se usó, venció o fue revocado." };
    if (msg.includes("FEEDBACK_CYCLE_CLOSED")) return { ok: false, error: "El periodo de evaluación ya cerró." };
    if (msg.includes("FEEDBACK_BAD_RESPONSE")) return { ok: false, error: "Responde todas las preguntas con una calificación de 1 a 5." };
    return { ok: false, error: "No se pudo enviar tu respuesta. Intenta de nuevo." };
  }
  return { ok: true };
}
