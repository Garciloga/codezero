import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { createAdminSupabase } from "../../../../lib/admin";
import { drainOutbound, outboundSenders } from "../../../../lib/service360/outbound-worker";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const reply = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
function authorized(req: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 16) return false;
  const expected = Buffer.from("Bearer " + secret), given = Buffer.from(req.headers.get("authorization") || "");
  return expected.length === given.length && timingSafeEqual(expected, given);
}

// Off unless explicitly enabled, so a deploy never starts sending queued replies by itself.
export async function GET(req: Request) {
  if (process.env.SERVICE360_OUTBOUND_CRON !== "1") return reply({ enabled: false });
  if (!authorized(req)) return reply({ error: "FORBIDDEN" }, 403);
  let senders;
  try {
    const admin = createAdminSupabase();
    senders = outboundSenders(process.env, async (name, args) => {
      const { data, error } = await admin.rpc(name, args);
      if (error) throw new Error("DATABASE");
      return data;
    });
  } catch {
    return reply({ error: "CONFIG" }, 503);
  }
  // Counts only: no recipients or message text in responses or logs.
  const summary = await drainOutbound(senders, Date.now() + 45_000);
  const unavailable = Object.values(summary).some((entry) => entry.unavailable > 0);
  return reply({ channels: senders.length, summary }, unavailable ? 207 : 200);
}
