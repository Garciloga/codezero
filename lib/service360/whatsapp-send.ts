import { decryptWhatsAppRecipient, isWhatsAppMessageId, whatsAppChannelDigest, whatsAppMessageHash, type WhatsAppAccount } from "./whatsapp.ts";
import { isService360Id } from "./values.ts";

type Rpc = (name: string, parameters: Record<string, unknown>) => Promise<unknown>;
type Graph = { version: string; accessToken: string };
type Outcome = { state: "accepted"; messageHash: string } | { state: "retry" | "failed" | "uncertain" };

function record(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === "object" ? value as Record<string, unknown> : {};
}

async function postGraphText(
  account: WhatsAppAccount, graph: Graph, phone: string, body: string, fetcher: typeof fetch,
): Promise<Outcome> {
  if (!/^v\d{1,3}\.\d{1,2}$/.test(graph.version) || !graph.accessToken || !/^\d{1,32}$/.test(account.phoneNumberId)) {
    return { state: "failed" };
  }
  let response: Response;
  try {
    response = await fetcher(`https://graph.facebook.com/${graph.version}/${account.phoneNumberId}/messages`, {
      method: "POST",
      headers: { Authorization: `Bearer ${graph.accessToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({ messaging_product: "whatsapp", recipient_type: "individual", to: phone,
        type: "text", text: { body, preview_url: false } }),
      redirect: "error",
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    return { state: "uncertain" };
  }
  if (response.status === 429) return { state: "retry" };
  if (response.status >= 400 && response.status < 500 && response.status !== 408) return { state: "failed" };
  if (!response.ok) return { state: "uncertain" };
  try {
    const payload = record(await response.json());
    const id = Array.isArray(payload.messages) ? record(payload.messages[0]).id : null;
    return isWhatsAppMessageId(id) ? { state: "accepted", messageHash: whatsAppMessageHash(id) } : { state: "uncertain" };
  } catch {
    return { state: "uncertain" };
  }
}

function acknowledgement(state: string) {
  if (state === "accepted") return "sent";
  if (state === "retry") return "retry";
  return "failed";
}

export async function sendNextWhatsAppReply(
  account: WhatsAppAccount, routingKey: string, graph: Graph, rpc: Rpc, fetcher: typeof fetch = fetch,
) {
  const channel = { p_channel: account.channelId, p_digest: whatsAppChannelDigest(account) };
  const claim = record(await rpc("service360_external_delivery", {
    ...channel, p_action: "claim", p_delivery: null, p_lease: null, p_outcome: null,
  }));
  if (claim.status !== "leased") return claim.status === "empty" ? "empty" : "unavailable";
  if (!isService360Id(claim.deliveryId) || !isService360Id(claim.leaseToken)) return "unavailable";
  const lease = { ...channel, p_delivery: claim.deliveryId, p_lease: claim.leaseToken };

  const preparation = record(await rpc("service360_whatsapp_prepare", {
    ...lease, p_phone_number: account.phoneNumberId,
  }));
  const status = preparation.status;
  let state: string;
  if (status === "reserved") {
    let result: Outcome = { state: "failed" };
    const { encryptedRecipient, threadId, body, sendBefore } = preparation;
    if (typeof encryptedRecipient === "string" && typeof threadId === "string" && typeof body === "string" &&
        typeof sendBefore === "string" && Date.parse(sendBefore) > Date.now()) {
      let phone: string | null;
      try {
        phone = decryptWhatsAppRecipient(encryptedRecipient, routingKey, account.channelId, threadId);
      } catch {
        phone = null;
      }
      if (phone && Date.parse(sendBefore) > Date.now()) result = await postGraphText(account, graph, phone, body, fetcher);
    }
    if (await rpc("service360_whatsapp_finish", {
      ...lease, p_outcome: result.state, p_hash: result.state === "accepted" ? result.messageHash : null,
    }) !== "recorded") return "unavailable";
    state = result.state;
  } else if (status === "accepted" || status === "retry" || status === "failed" || status === "uncertain" || status === "unavailable") {
    state = status;
  } else {
    return "unavailable";
  }
  const ack = record(await rpc("service360_external_delivery", {
    ...lease, p_action: "ack", p_outcome: acknowledgement(state),
  }));
  return ack.status === "acknowledged" || ack.status === "duplicate" ? state : "unavailable";
}
