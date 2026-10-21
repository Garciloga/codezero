/**
 * Stripe webhook claim (issue #137). Uses the transactional RPCs
 * stripe_claim_webhook_event / stripe_finish_webhook_event when installed and
 * falls back to the previous table writes while a database lacks them.
 * Only an already processed event is acknowledged with 200; an event another
 * worker is still handling answers 503 so Stripe retries it later.
 */
export type ClaimOutcome = "claimed" | "processed" | "busy" | "error";
export type ClaimResult = { outcome: ClaimOutcome; claim: string | null; legacy: boolean };

type RpcError = { code?: string; message?: string } | null;
type Db = {
  rpc: (fn: string, args: Record<string, unknown>) => PromiseLike<{ data: unknown; error: RpcError }>;
  from: (table: string) => any;
};

export const WEBHOOK_STALE_MS = 5 * 60 * 1000;

/** PostgREST answers PGRST202 (or PostgreSQL 42883) when the function is not deployed. */
export function isMissingFunction(error: RpcError) {
  return !!error && (error.code === "PGRST202" || error.code === "42883");
}

export function claimResponse(outcome: ClaimOutcome): Response | null {
  if (outcome === "processed") return Response.json({ received: true, duplicate: true });
  if (outcome === "busy") return new Response("Webhook event in progress", { status: 503, headers: { "retry-after": "60" } });
  if (outcome === "error") return new Response("Webhook claim failed", { status: 500 });
  return null;
}

export async function claimWebhookEvent(db: Db, eventId: string, eventType: string, now = new Date()): Promise<ClaimResult> {
  const claim = crypto.randomUUID();
  const { data, error } = await db.rpc("stripe_claim_webhook_event", { p_event_id: eventId, p_event_type: eventType, p_claim: claim });
  if (!error) {
    if (data === "claimed") return { outcome: "claimed", claim, legacy: false };
    if (data === "processed") return { outcome: "processed", claim: null, legacy: false };
    if (data === "busy") return { outcome: "busy", claim: null, legacy: false };
    return { outcome: "error", claim: null, legacy: false };
  }
  if (!isMissingFunction(error)) return { outcome: "error", claim: null, legacy: false };
  return { ...(await legacyClaim(db, eventId, eventType, now)), claim: null, legacy: true };
}

export async function finishWebhookEvent(db: Db, eventId: string, result: ClaimResult, success: boolean, message?: string) {
  if (!result.legacy && result.claim) {
    const { data, error } = await db.rpc("stripe_finish_webhook_event", {
      p_event_id: eventId, p_claim: result.claim, p_success: success, p_error: success ? null : (message ?? "").slice(0, 400),
    });
    return !error && data === true;
  }
  const nowIso = new Date().toISOString();
  const { error } = await db
    .from("stripe_webhook_events")
    .update(success
      ? { status: "processed", processed_at: nowIso, last_error: null, updated_at: nowIso }
      : { status: "failed", last_error: (message ?? "").slice(0, 1000), updated_at: nowIso })
    .eq("event_id", eventId);
  return !error;
}

async function legacyClaim(db: Db, eventId: string, eventType: string, now: Date): Promise<{ outcome: ClaimOutcome }> {
  const nowIso = now.toISOString();
  const { data: existing, error: readError } = await db
    .from("stripe_webhook_events")
    .select("event_id,status,attempts,updated_at")
    .eq("event_id", eventId)
    .maybeSingle();
  if (readError) return { outcome: "error" };
  if (existing?.status === "processed") return { outcome: "processed" };
  if (existing?.status === "processing" && existing.updated_at && now.getTime() - new Date(existing.updated_at).getTime() < WEBHOOK_STALE_MS) {
    return { outcome: "busy" };
  }
  if (existing) {
    const { error } = await db
      .from("stripe_webhook_events")
      .update({ status: "processing", attempts: Number(existing.attempts ?? 0) + 1, last_error: null, updated_at: nowIso })
      .eq("event_id", eventId);
    return { outcome: error ? "error" : "claimed" };
  }
  const { error } = await db
    .from("stripe_webhook_events")
    .insert({ event_id: eventId, event_type: eventType, status: "processing", attempts: 1, processed_at: null, updated_at: nowIso });
  if (error) return { outcome: error.code === "23505" ? "busy" : "error" };
  return { outcome: "claimed" };
}
