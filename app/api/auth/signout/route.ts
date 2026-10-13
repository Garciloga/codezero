import { createServerSupabase } from "../../../../lib/supabase-server";
import { NextResponse } from "next/server";
import { isTrustedBrowserRequest } from "../../../../lib/security";

export async function POST(req: Request) {
  if (!isTrustedBrowserRequest(req)) {
    return new Response("Invalid request origin", { status: 403 });
  }

  try {
    const supabase = await createServerSupabase();
    const { error } = await supabase.auth.signOut();
    // Never claim successful logout if the provider could not invalidate the session.
    if (error) return new Response("SIGNOUT_UNAVAILABLE", { status: 503 });
  } catch {
    return new Response("SIGNOUT_UNAVAILABLE", { status: 503 });
  }

  return NextResponse.redirect(
    new URL("/login", process.env.NEXT_PUBLIC_APP_URL ?? req.url),
    303
  );
}
