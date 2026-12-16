"use server";
import { createHash } from "node:crypto";
import { consumeRateLimit } from "../../../lib/rate-limit";
import { screeningEnabled, TOKEN_RE } from "../../../lib/screening/feature";
import { screeningError } from "../../../lib/screening/errors";
import { createServerSupabase } from "../../../lib/supabase-server";
import type { FormResult } from "../../screening/ui";

const YES = ["yes", "no", "partially"];
/** Referee response: factual, job-related fields only. */
export async function submitReferenceAction(fd: FormData): Promise<FormResult> {
  if (!screeningEnabled()) return { ok: false, error: "Función no habilitada." };
  const token = String(fd.get("token") ?? "");
  if (!TOKEN_RE.test(token)) return { ok: false, error: "El enlace venció o ya no está disponible." };
  try {
    const rl = await consumeRateLimit("screening-referee:" + createHash("sha256").update(token).digest("hex").slice(0, 24), 10, 3600);
    if (!rl.allowed) return { ok: false, error: "Demasiadas solicitudes. Intenta más tarde." };
  } catch { return { ok: false, error: "No se pudo completar la acción." }; }
  const g = (k: string) => String(fd.get(k) ?? "").trim().slice(0, 600);
  const p: Record<string, string> = {};
  for (const k of ["worked_together", "position_actual", "start_date", "end_date", "responsibilities_notes", "referee_role", "comments"]) if (g(k)) p[k] = g(k);
  for (const k of ["position_confirmed", "dates_confirmed", "responsibilities_confirmed"]) if (YES.includes(g(k))) p[k] = g(k);
  if (fd.get("declined") === "1") p.declined = "yes";
  const supabase = await createServerSupabase();
  const { error } = await supabase.rpc("screening_reference_submit", { p_token: token, p });
  if (error) return { ok: false, error: screeningError(error) };
  return { ok: true, message: "Gracias. Tu respuesta quedó registrada y será revisada por una persona." };
}
