import { NextResponse } from "next/server";
import { createAdminSupabase, requireOwner } from "../../../../lib/admin";
import { createServerSupabase } from "../../../../lib/supabase-server";
import { trustedWorkspaceMutation, isUuid } from "../../../../lib/workspace-sandbox";
import { consumeRateLimit } from "../../../../lib/rate-limit";
import { boundedJson } from "../../../../lib/bounded-json";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const reply = (error: string, status: number) =>
  NextResponse.json({ error }, { status, headers: { "Cache-Control": "private, no-store" } });
const enabled = () => process.env.GARCILOGA_NARA_QUEUE_ENABLED === "1";

async function ownerId(): Promise<string | null> {
  const server = await createServerSupabase();
  const { data: { user }, error } = await server.auth.getUser();
  if (error || !user) return null;
  try { await requireOwner(user.id); return user.id; } catch { return null; }
}

export async function GET() {
  if (!enabled()) return reply("NOT_FOUND", 404);
  const actor = await ownerId();
  if (!actor) return reply("FORBIDDEN", 403);
  const { data, error } = await createAdminSupabase().rpc("nara_queue_owner_list", {
    p_actor: actor, p_limit: 50
  });
  if (error) return reply("QUEUE_UNAVAILABLE", 503);
  return NextResponse.json({ jobs: data ?? [], publishingEnabled: false },
    { headers: { "Cache-Control": "private, no-store" } });
}

/** This endpoint ONLY changes approval states. It does not call any provider. */
export async function POST(request: Request) {
  if (!enabled()) return reply("NOT_FOUND", 404);
  if (!trustedWorkspaceMutation(request)) return reply("INVALID_ORIGIN", 403);
  const actor = await ownerId();
  if (!actor) return reply("FORBIDDEN", 403);
  const limit = await consumeRateLimit("nara-queue-owner:" + actor, 20, 300);
  if (!limit.allowed) return reply("RATE_LIMITED", 429);
  let body: Record<string, unknown>;
  try {
    const parsed = await boundedJson(request, 2048);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw Error("invalid");
    body = parsed as Record<string, unknown>;
  } catch { return reply("INVALID_REQUEST", 400); }
  const action = body.action;
  if (!["submit", "approve", "reject", "schedule"].includes(String(action)))
    return reply("INVALID_ACTION", 400);
  if (typeof body.jobId !== "string" || !isUuid(body.jobId) ||
      !Number.isInteger(body.expectedRevision) || Number(body.expectedRevision) < 1 ||
      typeof body.expectedStatus !== "string" ||
      !["draft", "pending_approval", "approved"].includes(body.expectedStatus))
    return reply("INVALID_REQUEST", 400);
  const { data, error } = await createAdminSupabase().rpc("nara_queue_owner_transition", {
    p_actor: actor,
    p_job: body.jobId,
    p_action: action,
    p_expected_revision: body.expectedRevision,
    p_expected_status: body.expectedStatus
  });
  if (error) return reply("QUEUE_TRANSITION_REJECTED", 409);
  return NextResponse.json({ status: data }, { headers: { "Cache-Control": "private, no-store" } });
}
