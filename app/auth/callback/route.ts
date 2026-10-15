import { createServerSupabase } from "../../../lib/supabase-server";
import { uiMessages } from "../../../lib/localization/server";
import { validLocale, translator, LOCALE_COOKIE, LANGUAGE_TAGS } from "../../../lib/localization/shared";
import { confirmSignup } from "../../../lib/signup-confirmation.mjs";

export async function GET(request: Request) {
  const state = await confirmSignup(request.url, createServerSupabase);
  const cookie = request.headers.get("cookie")?.split(";").map(part => part.trim()).find(part => part.startsWith(LOCALE_COOKIE + "="))?.slice(LOCALE_COOKIE.length + 1);
  const locale = validLocale(cookie) ? cookie : "es";
  const t = translator(await uiMessages(locale));
  const escape = (value: string) => value.replace(/[&<>"']/g, char => ({"&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;"}[char]!));
  const verified = state === "verified";
  const title = verified ? "Correo verificado" : state === "invalid" ? "Este enlace no es válido o ya venció" : "No pudimos confirmar el correo en este momento";
  const message = verified ? "Tu correo ha sido verificado. Ya puedes iniciar sesión." : state === "invalid" ? "Vuelve al registro para solicitar otro enlace." : "No pudimos comprobar tu acceso. Intenta de nuevo en unos momentos.";
  const loginLabel = escape(t("Iniciar sesión"));
  const registerLabel = escape(t("Volver al registro"));
  return new Response(`<!doctype html><html lang="${LANGUAGE_TAGS[locale]}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>${escape(t(title))} · Garciloga</title><style>body{margin:0;background:#F1F6F3;color:#0E2A22;font:1rem/1.6 system-ui,sans-serif}main{box-sizing:border-box;max-width:40rem;margin:8vh auto;padding:clamp(1rem,5vw,2.5rem);background:#fff;border:1px solid #DCEBE4;border-radius:28px}h1{font-size:clamp(1.5rem,5vw,2rem);line-height:1.2}a{display:inline-flex;align-items:center;justify-content:center;box-sizing:border-box;min-height:44px;padding:.65rem 1.2rem;margin:.5rem .25rem .5rem 0;border-radius:999px;background:#09634D;color:#fff;text-decoration:none}a+a{background:#FFE8DC;color:#8F2A08}a:focus-visible{outline:3px solid #FF8A5B;outline-offset:3px}@media(max-width:42rem){main{margin:1rem}}</style></head><body><main><h1>${escape(t(title))}</h1><p role="status">${escape(t(message))}</p><a href="/login">${loginLabel}</a> · <a href="/login?modo=registro">${registerLabel}</a></main></body></html>`, {
    status: verified ? 200 : state === "invalid" ? 400 : 503,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "private, no-store, max-age=0",
      "Referrer-Policy": "no-referrer",
      "X-Robots-Tag": "noindex, nofollow, noarchive"
    }
  });
}
