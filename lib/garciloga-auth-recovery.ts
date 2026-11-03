/** Utilities for sending recovery mail as Garciloga without Supabase SMTP. */
export const GARCILOGA_AUTH_FROM = "Garciloga <acceso@garciloga.com>";
export const GARCILOGA_RECOVERY_SUBJECT = "Garciloga | Restablece tu contraseña";

export function garcilogaAppOrigin(raw: string | undefined): string {
  if (!raw) throw new Error("APP_ORIGIN_MISSING");
  const url = new URL(raw);
  if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash ||
      url.pathname !== "/" || url.port) throw new Error("APP_ORIGIN_INVALID");
  const hostname = url.hostname.toLowerCase();
  if (hostname !== "garciloga.com" && !hostname.endsWith(".garciloga.com") &&
      !hostname.endsWith(".vercel.app")) throw new Error("APP_ORIGIN_UNTRUSTED");
  return url.origin;
}

export function garcilogaRecoveryLink(origin: string, tokenHash: string): string {
  const url = new URL(garcilogaAppOrigin(origin) + "/api/auth/recovery/confirm");
  if (!/^[a-f0-9]{64}$/i.test(tokenHash)) throw new Error("TOKEN_INVALID");
  url.searchParams.set("token_hash", tokenHash);
  return url.toString();
}

function escapeHtml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/"/g, "&quot;")
    .replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export function garcilogaRecoveryMessage(link: string) {
  const href = escapeHtml(link);
  const subject = GARCILOGA_RECOVERY_SUBJECT;
  const text = "Solicitaste restablecer la contraseña de tu cuenta de Garciloga.\n\n" +
    "Abre este enlace personal y confirma la solicitud:\n" + link + "\n\n" +
    "Si no solicitaste este cambio, puedes ignorar el mensaje. No compartas el enlace.";
  const html = `<!DOCTYPE html><html lang="es"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"></head><body style="margin:0;background-color:#f1f6f2;font-family:Arial,Helvetica,sans-serif;">
<table width="100%" cellpadding="0" cellspacing="0" border="0" role="presentation"><tr><td align="center" style="padding:36px 16px;">
<table width="100%" cellpadding="0" cellspacing="0" border="0" role="presentation" style="max-width:560px;background-color:#ffffff;border-radius:12px;">
<tr><td bgcolor="#153d2e" style="background-color:#153d2e;padding:26px;text-align:center;color:#ffffff;font-size:26px;font-weight:bold;">Garciloga</td></tr>
<tr><td style="padding:30px;"><h1 style="color:#173d30;font-size:23px;line-height:30px;">Restablece tu contraseña</h1><p style="color:#354c42;font-size:15px;line-height:24px;">Recibimos una solicitud para restablecer tu acceso a Garciloga.</p>
<table width="100%" cellpadding="0" cellspacing="0" border="0" role="presentation"><tr><td align="center" style="padding:20px;"><a href="${href}" style="display:inline-block;background-color:#247650;color:#ffffff;text-decoration:none;font-size:15px;font-weight:bold;padding:14px 20px;border-radius:8px;">Continuar de forma segura</a></td></tr></table>
<p style="color:#5a6c61;font-size:13px;line-height:21px;">Si no solicitaste este cambio, ignora este correo. Nunca compartas el enlace ni tu contraseña.</p></td></tr>
<tr><td bgcolor="#f4f8f5" style="background-color:#f4f8f5;text-align:center;padding:20px;color:#677e71;font-size:12px;">Garciloga · Seguridad de la cuenta</td></tr></table></td></tr></table></body></html>`;
  return {subject, text, html};
}
