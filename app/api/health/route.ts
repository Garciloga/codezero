import { NextResponse } from "next/server";
import { createAdminSupabase } from "../../../lib/admin";

export const dynamic = "force-dynamic";

export async function GET() {
  const startedAt = Date.now();

  try {
    const admin = createAdminSupabase();
    const { error } = await admin
      .from("levels")
      .select("id", { count: "exact", head: true });

    if (error) {
      // Never log error messages, headers, URLs or credentials.
      const code = typeof error.code === "string" && /^[A-Z0-9]{1,12}$/.test(error.code) ? error.code : "UNCLASSIFIED";
      console.error("[health] database check failed", { code, latencyMs: Date.now() - startedAt });
      return NextResponse.json(
        { ok: false, database: false },
        { status: 503, headers: { "Cache-Control": "no-store" } }
      );
    }

    return NextResponse.json(
      {
        ok: true,
        database: true,
        latencyMs: Date.now() - startedAt,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    const kind = error instanceof TypeError ? "TypeError" : "OtherError";
    console.error("[health] database check exception", { kind, hasUrl: Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL?.trim()), hasSecret: Boolean(process.env.SUPABASE_SECRET_KEY?.trim()), secretFormat: /^sb_secret_[A-Za-z0-9_-]+$/.test(process.env.SUPABASE_SECRET_KEY ?? "") ? "modern" : /^eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(process.env.SUPABASE_SECRET_KEY ?? "") ? "legacy" : "unrecognized" });
    return NextResponse.json(
      { ok: false, database: false },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }
}
