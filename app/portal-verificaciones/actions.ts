"use server";
/** External client portal actions. Clients are not organization members and consume no seats. */
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { screeningEnabled, TOKEN_RE, UUID_RE } from "../../lib/screening/feature";
import { screeningError } from "../../lib/screening/errors";
import { createServerSupabase } from "../../lib/supabase-server";
import type { FormResult } from "../screening/ui";

const v = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();

export async function clientRequestCaseAction(fd: FormData): Promise<FormResult> {
  if (!screeningEnabled()) return { ok: false, error: "Función no habilitada." };
  const client = v(fd, "clientId"), pkg = v(fd, "packageId");
  if (!UUID_RE.test(client) || !UUID_RE.test(pkg)) return { ok: false, error: "Paquete no válido." };
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc("screening_client_request_case", { p_client: client, p: { name: v(fd, "name"), email: v(fd, "email"), role: v(fd, "role"), country: v(fd, "country"), external_ref: v(fd, "externalRef"), package_id: pkg } });
  if (error || !(data as { consentToken?: string })?.consentToken) return { ok: false, error: screeningError(error) };
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "";
  const origin = process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "") || `${h.get("x-forwarded-proto") ?? "https"}://${host}`;
  revalidatePath("/portal-verificaciones");
  return { ok: true, message: "Solicitud registrada. Envía este enlace de consentimiento a la persona candidata (válido 14 días).", link: `${origin}/consentimiento/${(data as { consentToken: string }).consentToken}` };
}
export async function clientAnswerAction(fd: FormData): Promise<FormResult> {
  if (!screeningEnabled()) return { ok: false, error: "Función no habilitada." };
  const id = v(fd, "clarificationId");
  if (!UUID_RE.test(id)) return { ok: false, error: "Solicitud no válida." };
  const supabase = await createServerSupabase();
  const { error } = await supabase.rpc("screening_client_answer", { p_id: id, p_text: v(fd, "text") });
  if (error) return { ok: false, error: screeningError(error) };
  revalidatePath("/portal-verificaciones");
  return { ok: true, message: "Respuesta enviada." };
}
export async function acceptClientInviteAction(fd: FormData): Promise<FormResult> {
  if (!screeningEnabled()) return { ok: false, error: "Función no habilitada." };
  const token = v(fd, "token");
  if (!TOKEN_RE.test(token)) return { ok: false, error: "El enlace venció o ya no está disponible." };
  const supabase = await createServerSupabase();
  const { error } = await supabase.rpc("screening_client_invite_accept", { p_token: token });
  if (error) return { ok: false, error: screeningError(error) };
  return { ok: true, message: "Acceso activado. Abre el portal de verificaciones." };
}
