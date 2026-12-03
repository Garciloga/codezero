import { asRecord, openEmailRouting, resendChannelDigest, resendProviderHash, type ResendAccount } from "./resend.ts";
import { isService360Id } from "./values.ts";

type Rpc = (name: string, parameters: Record<string, unknown>) => Promise<unknown>;
type SendResult = { state: "accepted"; hash: string } | { state: "retry" | "failed" };

async function sendPlainText(
  account: ResendAccount, routingKey: string, threadId: string, envelope: string, body: string,
  deliveryId: string, sendBefore: string, apiKey: string, fetcher: typeof fetch,
): Promise<SendResult> {
  let routing: ReturnType<typeof openEmailRouting>;
  try { routing = openEmailRouting(account, routingKey, threadId, envelope); } catch { return { state: "failed" }; }
  if (account.allowedSenders.length && !account.allowedSenders.includes(routing.to)) return { state: "failed" };
  if (!(Date.parse(sendBefore) > Date.now())) return { state: "retry" };

  let response: Response;
  try {
    response = await fetcher("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json",
        "Idempotency-Key": `service360/${account.channelId}/${deliveryId}` },
      body: JSON.stringify({ from: account.sendFrom, to: [routing.to], reply_to: routing.replyTo,
        subject: routing.subject, text: body,
        headers: routing.parent ? { "In-Reply-To": routing.parent, References: routing.parent } : undefined,
        tags: [{ name: "service360_channel", value: account.channelId }, { name: "service360_delivery", value: deliveryId }] }),
      redirect: "error",
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    return { state: "retry" };
  }
  if (response.status >= 500 || [408, 429].includes(response.status)) return { state: "retry" };
  try {
    const payload = asRecord(await response.json());
    if (response.ok) return isService360Id(payload.id)
      ? { state: "accepted", hash: resendProviderHash(payload.id) } : { state: "retry" };
    return { state: response.status === 409 && payload.name === "concurrent_idempotent_requests" ? "retry" : "failed" };
  } catch {
    return { state: response.ok ? "retry" : "failed" };
  }
}

export async function sendNextResendReply(
  account: ResendAccount, routingKey: string, apiKey: string, rpc: Rpc, fetcher: typeof fetch = fetch,
) {
  const channel = { p_channel: account.channelId, p_digest: resendChannelDigest(account) };
  const claim = asRecord(await rpc("service360_external_delivery", {
    ...channel, p_action: "claim", p_delivery: null, p_lease: null, p_outcome: null,
  }));
  if (claim.status !== "leased") return claim.status === "empty" ? "empty" : "unavailable";
  if (!isService360Id(claim.deliveryId) || !isService360Id(claim.leaseToken)) return "unavailable";
  const lease = { ...channel, p_delivery: claim.deliveryId, p_lease: claim.leaseToken };
  const reservation = asRecord(await rpc("service360_resend_prepare", {
    ...lease, p_mailbox: account.mailbox, p_send_from: account.sendFrom,
  }));
  let state: string;
  if (reservation.status === "reserved") {
    const { threadId, envelope, body, sendBefore } = reservation;
    if (typeof threadId !== "string" || typeof envelope !== "string" || typeof body !== "string" || typeof sendBefore !== "string") {
      return "unavailable";
    }
    const outcome = await sendPlainText(account, routingKey, threadId, envelope, body, claim.deliveryId, sendBefore, apiKey, fetcher);
    if (outcome.state === "accepted" &&
        await rpc("service360_resend_finish", { ...lease, p_hash: outcome.hash }) !== "recorded") return "unavailable";
    state = outcome.state;
  } else if (["accepted","failed","suppressed","unavailable"].includes(String(reservation.status))) {
    state = String(reservation.status);
  } else return "unavailable";

  const ack = asRecord(await rpc("service360_external_delivery", {
    ...lease, p_action: "ack", p_outcome: state === "accepted" ? "sent" : state === "retry" ? "retry" : "failed",
  }));
  return ack.status === "acknowledged" || ack.status === "duplicate" ? state : "unavailable";
}
