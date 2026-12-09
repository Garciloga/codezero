import "server-only";
import { createAdminSupabase } from "../admin";

/**
 * Invitaciones externas por correo con la infraestructura existente (notify_email → notification_outbox → dispatcher).
 * El enlace contiene el token de un solo uso; la base solo guarda su SHA-256 en la invitación.
 * Si el remitente o la URL pública no están configurados devuelve "not_configured" y la UI muestra el enlace para copiarlo.
 */
export type GuestMail = { invitationId: string; token: string; email: string; subject: string; campaign: string; organization?: string | null; expiresAt?: string | null };
export type MailOutcome = "queued" | "not_configured" | "failed";

function sender() {
  const from = process.env.PERF_FEEDBACK_EMAIL_FROM ?? process.env.GARCILOGA_OPS_ALERT_FROM;
  const app = process.env.NEXT_PUBLIC_APP_URL;
  return from && app ? { from, app: app.replace(/\/$/, "") } : null;
}

export function guestMailConfigured(): boolean { return sender() !== null; }

function body(m: GuestMail, link: string, reminder: boolean) {
  const org = m.organization ? ` de ${m.organization}` : "";
  return [
    reminder ? "Recordatorio: aún puedes compartir tu opinión." : "Hola:",
    "",
    `El equipo${org} te invita a dar retroalimentación confidencial sobre ${m.subject} (${m.campaign}).`,
    "Son pocas preguntas con escala del 1 al 5 y un comentario opcional; toma unos 3 minutos.",
    "",
    `Responder: ${link}`,
    "",
    "Tu respuesta es confidencial: la empresa solo ve promedios cuando hay al menos 3 respuestas y el periodo cerró.",
    "No necesitas cuenta ni contraseña. Si no esperabas este correo, puedes ignorarlo.",
    reminder ? "Por seguridad, este enlace sustituye al que recibiste antes." : "",
  ].filter((l, i, a) => l !== "" || a[i - 1] !== "").join("\n");
}

export async function sendGuestInvitation(m: GuestMail, kind: "invite" | "renew" | "reminder"): Promise<MailOutcome> {
  const cfg = sender();
  if (!cfg) return "not_configured";
  const link = `${cfg.app}/retro/${m.token}`;
  try {
    const admin = createAdminSupabase();
    const { error } = await admin.rpc("notify_email", {
      p_dedupe: `perf-guest:${m.invitationId}:${kind}:${m.token.slice(0, 12)}`,
      p_template: `perf.guest_${kind}`, p_category: "invitation", p_user: null, p_email: m.email, p_sender: cfg.from,
      p_subject: kind === "reminder" ? `Recordatorio: retroalimentación sobre ${m.subject}` : `Te invitan a dar retroalimentación sobre ${m.subject}`,
      p_body: body(m, link, kind === "reminder"),
    });
    return error ? "failed" : "queued";
  } catch { return "failed"; }
}
