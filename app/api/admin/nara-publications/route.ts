import { NextResponse } from "next/server";
import { createAdminSupabase, requireOwner } from "../../../../lib/admin";
import { createServerSupabase } from "../../../../lib/supabase-server";
import { trustedWorkspaceMutation, isUuid } from "../../../../lib/workspace-sandbox";
import { consumeRateLimit } from "../../../../lib/rate-limit";
import { boundedJson } from "../../../../lib/bounded-json";
import { buildDraft, configuredTargets } from "../../../../lib/nara/publication-authoring";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const reply = (error: string, status: number) =>
  NextResponse.json({ error }, { status, headers: { "Cache-Control": "private, no-store" } });
const enabled = () => process.env.GARCILOGA_NARA_QUEUE_ENABLED === "1";
const targets = () => configuredTargets(process.env.GARCILOGA_NARA_ALLOWED_TARGETS);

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
  const admin = createAdminSupabase();
  const [jobsResult, receiptsResult, autonomyResult, executionResult, handoverResult] = await Promise.all([
    admin.rpc("nara_queue_owner_list", { p_actor: actor, p_limit: 50 }),
    admin.rpc("nara_queue_owner_receipts", { p_actor: actor, p_limit: 50 }),
    admin.rpc("nara_queue_owner_get_autonomy", { p_actor: actor }),
    admin.rpc("nara_queue_owner_execution_state", { p_actor: actor }),
    admin.rpc("nara_queue_owner_handover_status", { p_actor: actor })
  ]);
  if (jobsResult.error || receiptsResult.error || autonomyResult.error ||
      executionResult.error || handoverResult.error)
    return reply("QUEUE_UNAVAILABLE", 503);
  const policy = Array.isArray(autonomyResult.data) ? autonomyResult.data[0] : null;
  const execution = Array.isArray(executionResult.data) ? executionResult.data[0] : null;
  const handover = Array.isArray(handoverResult.data) ? handoverResult.data[0] : null;
  return NextResponse.json({
    jobs: jobsResult.data ?? [], receipts: receiptsResult.data ?? [],
    targets: targets(), publishingEnabled: false,
    autonomousSchedulingAvailable: process.env.GARCILOGA_NARA_AUTONOMOUS_SCHEDULING_ENABLED === "1",
    execution: execution ?? {active_executor:"chatgpt",backend_ready:false},
    handover: handover ?? {active_executor:"chatgpt",backend_ready:false,
      handover_attested:false,evidence_valid_until:null,
      external_weekly_posts:null,evidence_week:null},
    autonomy: policy ?? { enabled: false, max_posts_per_day: 2,
      allowed_channels: ["linkedin","facebook","instagram","tiktok"],
      policy_revision: null, paid_spend_allowed: false }
  }, { headers: { "Cache-Control": "private, no-store" } });
}

/** Owner-only editorial state changes. No provider API or autonomous publishing. */
export async function POST(request: Request) {
  if (!enabled()) return reply("NOT_FOUND", 404);
  if (!trustedWorkspaceMutation(request)) return reply("INVALID_ORIGIN", 403);
  const actor = await ownerId();
  if (!actor) return reply("FORBIDDEN", 403);
  const limit = await consumeRateLimit("nara-queue-owner:" + actor, 20, 300);
  if (!limit.allowed) return reply("RATE_LIMITED", 429);
  let body: Record<string, unknown>;
  try {
    const parsed = await boundedJson(request, 12000);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw Error("invalid");
    body = parsed as Record<string, unknown>;
  } catch { return reply("INVALID_REQUEST", 400); }

  const action = body.action;
  if (action === "autonomy_settings") {
    if (typeof body.enabled !== "boolean" ||
      !Number.isInteger(body.maxPostsPerDay) || Number(body.maxPostsPerDay) < 1 ||
      Number(body.maxPostsPerDay) > 6 ||
      !Array.isArray(body.channels) ||
      body.channels.length < 1 || body.channels.length > 4 ||
      body.channels.some(c => typeof c !== "string" ||
        !["linkedin","facebook","instagram","tiktok"].includes(c)) ||
      new Set(body.channels).size !== body.channels.length ||
      (body.expectedPolicyRevision !== null &&
        (!Number.isSafeInteger(body.expectedPolicyRevision) ||
        Number(body.expectedPolicyRevision) < 1))
    ) return reply("INVALID_AUTONOMY_POLICY", 400);
    if (body.enabled && body.channels.some(c => !targets().some(t => t.channel === c)))
      return reply("TARGET_NOT_CONFIGURED", 409);
    const { data, error } = await createAdminSupabase().rpc("nara_queue_owner_set_autonomy", {
      p_actor: actor,
      p_enabled: body.enabled,
      p_max_daily: body.maxPostsPerDay,
      p_channels: body.channels,
      p_expected_revision: body.expectedPolicyRevision
    });
    if (error) return reply("AUTONOMY_POLICY_REJECTED", 409);
    return NextResponse.json({ saved: true, policyRevision: data,
      autonomousSchedulingAvailable:
        process.env.GARCILOGA_NARA_AUTONOMOUS_SCHEDULING_ENABLED === "1"
    }, { headers: { "Cache-Control": "private, no-store" } });
  }
  if (action === "draft_create" || action === "draft_update") {
    let draft: ReturnType<typeof buildDraft>;
    try { draft = buildDraft(body, targets()); }
    catch { return reply("INVALID_DRAFT_OR_TARGET", 400); }
    const editing = action === "draft_update";
    if (editing && (typeof body.jobId !== "string" || !isUuid(body.jobId) ||
      !Number.isInteger(body.expectedRevision) || Number(body.expectedRevision) < 1 ||
      typeof body.expectedStatus !== "string" ||
      !["draft","pending_approval","approved","scheduled"].includes(body.expectedStatus)))
      return reply("INVALID_REVISION", 400);
    const { data, error } = await createAdminSupabase().rpc("nara_queue_owner_save_draft", {
      p_actor: actor,
      p_job: editing ? body.jobId : null,
      p_expected_revision: editing ? body.expectedRevision : null,
      p_expected_status: editing ? body.expectedStatus : null,
      p_workspace_id: draft.workspaceId,
      p_channel: draft.channel,
      p_account_id: draft.accountId,
      p_account_identity: draft.accountIdentity,
      p_provider: draft.provider,
      p_payload: draft.payload,
      p_content_hash: draft.contentHash,
      p_due_at: draft.dueAt
    });
    if (error) return reply(error.code === "PGRST202" ? "QUEUE_MIGRATION_REQUIRED" :
      error.code === "23505" ? "DUPLICATE_CONTENT" : "DRAFT_SAVE_REJECTED",
      error.code === "PGRST202" ? 503 : 409);
    // Standing delegation replaces per-post approval. This schedules internally
    // only; there is no provider write adapter in this route.
    let scheduledAutonomously = false;
    if (process.env.GARCILOGA_NARA_AUTONOMOUS_SCHEDULING_ENABLED === "1") {
      const { data: policyRows, error: policyError } = await createAdminSupabase()
        .rpc("nara_queue_owner_get_autonomy", { p_actor: actor });
      if (!policyError && Array.isArray(policyRows) && policyRows[0]?.enabled) {
        const attempt = await createAdminSupabase()
          .rpc("nara_queue_autonomous_schedule", { p_job: data });
        if (attempt.error) return reply("DRAFT_SAVED_BUT_AUTONOMY_FAILED", 503);
        scheduledAutonomously = attempt.data === true;
      }
    }
    return NextResponse.json({
      jobId: data, saved: true, scheduledAutonomously, published: false
    }, { headers: { "Cache-Control": "private, no-store" } });
  }

  if (!["submit", "approve", "reject", "schedule", "cancel"].includes(String(action)))
    return reply("INVALID_ACTION", 400);
  if (typeof body.jobId !== "string" || !isUuid(body.jobId) ||
      !Number.isInteger(body.expectedRevision) || Number(body.expectedRevision) < 1 ||
      typeof body.expectedStatus !== "string" ||
      !["draft", "pending_approval", "approved", "scheduled"].includes(body.expectedStatus) ||
      typeof body.expectedContentHash !== "string" ||
      !/^[a-f0-9]{64}$/.test(body.expectedContentHash) ||
      typeof body.expectedDueAt !== "string" ||
      !Number.isFinite(Date.parse(body.expectedDueAt)) ||
      typeof body.expectedProvider !== "string" ||
      typeof body.expectedChannel !== "string" ||
      typeof body.expectedAccountId !== "string")
    return reply("INVALID_REQUEST", 400);

  // Destination may have been disconnected after draft creation. Fail closed.
  if (action !== "reject" && action !== "cancel" && !targets().some(t =>
    t.provider === body.expectedProvider &&
    t.channel === body.expectedChannel &&
    t.accountId === body.expectedAccountId
  )) return reply("TARGET_NOT_CONFIGURED", 409);

  const reviewedFields = {
    p_actor: actor,
    p_job: body.jobId,
    p_expected_revision: body.expectedRevision,
    p_expected_status: body.expectedStatus,
    p_expected_content_hash: body.expectedContentHash,
    p_expected_due_at: body.expectedDueAt,
    p_expected_provider: body.expectedProvider,
    p_expected_channel: body.expectedChannel,
    p_expected_account_id: body.expectedAccountId
  };
  const { data, error } = action === "cancel"
    ? await createAdminSupabase().rpc("nara_queue_owner_cancel_pending", reviewedFields)
    : await createAdminSupabase().rpc("nara_queue_owner_transition_guarded", {
        ...reviewedFields, p_action: action
      });
  if (error) return reply(action === "cancel" ? "CANCELLATION_REJECTED" : "QUEUE_TRANSITION_REJECTED", 409);
  return NextResponse.json({ status: data }, { headers: { "Cache-Control": "private, no-store" } });
}
