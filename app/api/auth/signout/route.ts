import { createServerSupabase } from "../../../../lib/supabase-server";
import { NextResponse } from "next/server";
import { isTrustedBrowserRequest } from "../../../../lib/security";
import { endSession } from "../../../../lib/end-session.mjs";

export async function POST(req: Request) {
  const headers = { "Cache-Control": "private, no-store, max-age=0", "Referrer-Policy": "no-referrer" };
  if (!isTrustedBrowserRequest(req)) {
    return new Response("Solicitud no permitida.", { status: 403, headers });
  }
  if (!await endSession(createServerSupabase)) {
    return new Response('<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>No se confirmó el cierre de sesión</title><main><h1>No pudimos confirmar el cierre de sesión</h1><p>Inténtalo de nuevo. Tu sesión puede seguir abierta.</p><form action="/api/auth/signout" method="post"><button>Reintentar cierre de sesión</button></form><a href="/profile">Volver al perfil</a></main></html>', {
      status: 503, headers: { ...headers, "Content-Type": "text/html; charset=utf-8" },
    });
  }
  const response = NextResponse.redirect(new URL("/login", req.url), 303);
  Object.entries(headers).forEach(([key, value]) => response.headers.set(key, value));
  return response;
}
