import {observeOperation} from "../../../../lib/operation-observability";
import { createServerSupabase } from "../../../../lib/supabase-server";
import { NextResponse } from "next/server";
import { isTrustedBrowserRequest } from "../../../../lib/security";

async function handlePOST(req: Request) {
  if (!isTrustedBrowserRequest(req)) {
    return new Response("Invalid request origin", { status: 403 });
  }

  const supabase = await createServerSupabase();
  const { error } = await supabase.auth.signOut({ scope: 'global' });
  if (error) return new Response('No pudimos cerrar la sesión. Intenta de nuevo.', {
    status: 503, headers: { 'Cache-Control': 'private, no-store', 'Retry-After': '5' },
  });

  const response = NextResponse.redirect(
    new URL("/login", process.env.NEXT_PUBLIC_APP_URL ?? req.url),
    303
  );
  response.headers.set('Cache-Control', 'private, no-store');
  return response;
}

export const POST=observeOperation("session",handlePOST,true);