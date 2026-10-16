import { createServerSupabase } from "../../../lib/supabase-server";
import { confirmSignup } from "../../../lib/signup-confirmation.mjs";

export async function GET(request: Request) {
  const state = await confirmSignup(request.url, createServerSupabase);
  const verified = state === "verified";
  const title = verified ? "Correo verificado" : state === "invalid" ? "Este enlace no es válido o ya venció" : "No pudimos confirmar el correo en este momento";
  const message = verified ? "Tu correo ha sido verificado. Ya puedes iniciar sesión." : "Vuelve al registro para solicitar otro enlace o inténtalo más tarde.";
  const loginLabel = "Iniciar sesión";
  const registerLabel = "Volver al registro";
  return new Response(`<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>${title} · Garciloga</title></head><body><main><h1>${title}</h1><p role="status">${message}</p><a href="/login">${loginLabel}</a> · <a href="/login?modo=registro">${registerLabel}</a></main></body></html>`, {
    status: verified ? 200 : state === "invalid" ? 400 : 503,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "private, no-store, max-age=0",
      "Referrer-Policy": "no-referrer",
      "X-Robots-Tag": "noindex, nofollow, noarchive"
    }
  });
}
