import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { createAdminSupabase } from "../../../../lib/admin";
import { screeningEnabled } from "../../../../lib/screening/feature";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Retention policy: candidate data of declined/withdrawn cases is redacted 30 days later.
export const SCREENING_RETENTION_DAYS = 30;
const reply = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
function authorized(req: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 16) return false;
  const expected = Buffer.from("Bearer " + secret), given = Buffer.from(req.headers.get("authorization") || "");
  return expected.length === given.length && timingSafeEqual(expected, given);
}

export async function GET(req: Request) {
  if (!screeningEnabled()) return reply({ enabled: false }, 200);
  if (!authorized(req)) return reply({ error: "FORBIDDEN" }, 403);
  const admin = createAdminSupabase();
  const { data, error } = await admin.rpc("screening_retention_sweep", { p_days: SCREENING_RETENTION_DAYS, p_limit: 50 });
  if (error) return reply({ error: "SWEEP_FAILED" }, 503);
  const paths = ((data as { objectPaths?: unknown[] } | null)?.objectPaths ?? []).filter((p): p is string => typeof p === "string");
  let removed = 0, removalFailed = false;
  for (let i = 0; i < paths.length; i += 100) {
    const { error: e } = await admin.storage.from("screening-evidence").remove(paths.slice(i, i + 100));
    if (e) removalFailed = true; else removed += Math.min(100, paths.length - i);
  }
  // Counts only: no candidate data in logs or responses.
  return reply({ redactedCases: (data as { redactedCases?: number })?.redactedCases ?? 0, filesRemoved: removed, removalFailed }, removalFailed ? 207 : 200);
}
