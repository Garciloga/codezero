// Facebook Messenger and Instagram Direct adapter for Service 360°. Uses the generic external ingress and delivery queue:
// the page-scoped id (PSID) travels only inside a deterministic sealed thread id, never in clear.
import { createCipheriv, createDecipheriv, createHash, createHmac, timingSafeEqual } from "node:crypto";
import { deriveRoutingKey } from "./routing-seal.ts";
import { externalResponse, isExternalJson } from "./external-ingress.ts";
import { isService360Id } from "./values.ts";

const MAX_WEBHOOK_BYTES = 512 * 1024;
const PURPOSE = "service360:messenger:thread:v1";
const PSID = /^\d{5,24}$/;

export type MessengerPage = {
  key: string; appSecret: string; verifyToken: string; pageId: string; pageToken: string;
  channelId: string; channelToken: string; routingKey: string;
  // Set for an Instagram professional account linked to the page; replies still go through the page.
  instagramId: string | null;
};
const prefix = (page: MessengerPage) => page.instagramId ? "ig:" : "fb:";
export type MessengerMessage = { eventId: string; threadId: string; subject: string; body: string };
type Ingest = (page: MessengerPage, message: MessengerMessage) => Promise<unknown>;
type Rpc = (name: string, parameters: Record<string, unknown>) => Promise<unknown>;

const record = (value: unknown): Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
const list = (value: unknown) => Array.isArray(value) ? value : [];
const sha256 = (value: string | Buffer) => createHash("sha256").update(value).digest("hex");
const equal = (a: string, b: string) => timingSafeEqual(Buffer.from(sha256(a), "hex"), Buffer.from(sha256(b), "hex"));

export function parseMessengerConfig(raw: string | undefined): Map<string, MessengerPage> {
  const pages = new Map<string, MessengerPage>();
  if (!raw) return pages;
  const rows = JSON.parse(raw);
  if (!Array.isArray(rows)) throw new Error("SERVICE360_MESSENGER_CONFIG");
  const channels = new Set<string>();
  for (const row of rows) {
    const { key, appSecret, verifyToken, pageId, pageToken, channelId, channelToken, routingKey, instagramId } = record(row);
    if (typeof key !== "string" || !/^[a-zA-Z0-9_-]{1,64}$/.test(key) || pages.has(key) ||
        typeof appSecret !== "string" || !/^[a-f0-9]{32,64}$/i.test(appSecret) ||
        typeof verifyToken !== "string" || !/^[A-Za-z0-9_-]{32,256}$/.test(verifyToken) ||
        typeof pageId !== "string" || !/^\d{5,24}$/.test(pageId) ||
        typeof pageToken !== "string" || !/^[A-Za-z0-9]{40,512}$/.test(pageToken) ||
        !isService360Id(channelId) || channels.has(channelId.toLowerCase()) ||
        typeof channelToken !== "string" || !/^s360_[a-f0-9]{64}$/i.test(channelToken) ||
        typeof routingKey !== "string" || !/^[a-f0-9]{64}$/i.test(routingKey) ||
        (instagramId !== undefined && (typeof instagramId !== "string" || !/^\d{5,24}$/.test(instagramId)))) throw new Error("SERVICE360_MESSENGER_CONFIG");
    channels.add(channelId.toLowerCase());
    pages.set(key, { key, appSecret, verifyToken, pageId, pageToken, channelId: channelId.toLowerCase(), channelToken, routingKey,
      instagramId: typeof instagramId === "string" ? instagramId : null });
  }
  return pages;
}

export function messengerChannelDigest(page: MessengerPage) { return sha256(page.channelToken); }

export function sealMessengerThread(psid: string, page: MessengerPage) {
  if (!PSID.test(psid)) throw new Error("SERVICE360_MESSENGER_PSID");
  const key = deriveRoutingKey(page.routingKey, PURPOSE);
  const nonce = createHmac("sha256", key).update(`${page.channelId}:${psid}`).digest().subarray(0, 12);
  const tag = prefix(page);
  const cipher = createCipheriv("aes-256-gcm", key, nonce);
  cipher.setAAD(Buffer.from(page.channelId));
  return tag + Buffer.concat([nonce, cipher.update(psid, "utf8"), cipher.final(), cipher.getAuthTag()]).toString("base64url");
}

export function openMessengerThread(threadId: string, page: MessengerPage) {
  if (!threadId.startsWith(prefix(page)) || !/^(fb|ig):[A-Za-z0-9_-]{40,120}$/.test(threadId)) throw new Error("SERVICE360_MESSENGER_THREAD");
  const payload = Buffer.from(threadId.slice(3), "base64url");
  const decipher = createDecipheriv("aes-256-gcm", deriveRoutingKey(page.routingKey, PURPOSE), payload.subarray(0, 12));
  decipher.setAAD(Buffer.from(page.channelId));
  decipher.setAuthTag(payload.subarray(-16));
  const psid = Buffer.concat([decipher.update(payload.subarray(12, -16)), decipher.final()]).toString("utf8");
  if (!PSID.test(psid)) throw new Error("SERVICE360_MESSENGER_THREAD");
  return psid;
}

export function verifyMessengerWebhook(request: Request, page: MessengerPage | undefined) {
  const params = new URL(request.url).searchParams;
  const token = params.get("hub.verify_token"), challenge = params.get("hub.challenge");
  if (!page || params.get("hub.mode") !== "subscribe" || !token || !challenge ||
      !/^\d{1,64}$/.test(challenge) || !equal(token, page.verifyToken)) return externalResponse(403, "forbidden");
  return new Response(challenge, { headers: { "Content-Type": "text/plain", "Cache-Control": "no-store" } });
}

// Text messages sent to this page by people; echoes, attachments and other pages' entries are skipped.
export function normalizeMessengerPayload(payload: unknown, page: MessengerPage): MessengerMessage[] | null {
  const root = record(payload);
  const account = page.instagramId ?? page.pageId;
  if (root.object !== (page.instagramId ? "instagram" : "page") || !Array.isArray(root.entry)) return null;
  const messages: MessengerMessage[] = [];
  for (const entryValue of root.entry) {
    const entry = record(entryValue);
    if (entry.id !== account) continue;
    for (const raw of list(entry.messaging)) {
      const event = record(raw);
      const sender = record(event.sender).id, recipient = record(event.recipient).id;
      const { mid, text, is_echo: echo } = record(event.message);
      if (echo === true || recipient !== account || sender === account || typeof sender !== "string" || !PSID.test(sender) ||
          typeof mid !== "string" || mid.length < 4 || mid.length > 256 || typeof text !== "string") continue;
      const body = text.replace(/\r\n?/g, "\n").trim();
      if (!body || body.length > 4000 || /[\u0000\uD800-\uDFFF]/u.test(body)) continue;
      const firstLine = body.split("\n")[0].replace(/[\u0000-\u001f\u007f]+/g, " ").trim();
      messages.push({ eventId: prefix(page) + sha256(mid), threadId: sealMessengerThread(sender, page),
        subject: Array.from(firstLine).slice(0, 80).join("") || (page.instagramId ? "Instagram" : "Messenger"), body });
    }
  }
  return messages;
}

async function readBytes(request: Request) {
  const reader = request.body?.getReader();
  if (!reader) return Buffer.alloc(0);
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const item = await reader.read();
      if (item.done) return Buffer.concat(chunks, size);
      size += item.value.byteLength;
      if (size > MAX_WEBHOOK_BYTES) { await reader.cancel(); return null; }
      chunks.push(item.value);
    }
  } finally {
    reader.releaseLock();
  }
}

export async function handleMessengerWebhook(request: Request, page: MessengerPage | undefined, ingest: Ingest) {
  const match = /^sha256=([a-f0-9]{64})$/i.exec(request.headers.get("x-hub-signature-256") ?? "");
  if (!page || !match) return externalResponse(403, "forbidden");
  if (!isExternalJson(request)) return externalResponse(415, "unsupported_media_type");
  let messages: MessengerMessage[] | null;
  try {
    const bytes = await readBytes(request);
    if (!bytes) return externalResponse(413, "body_too_large");
    const expected = createHmac("sha256", page.appSecret).update(bytes).digest();
    if (!timingSafeEqual(expected, Buffer.from(match[1], "hex"))) return externalResponse(403, "forbidden");
    messages = normalizeMessengerPayload(JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)), page);
  } catch {
    return externalResponse(400, "invalid");
  }
  if (!messages) return externalResponse(400, "invalid");
  let retry = false;
  for (const message of messages) {
    try {
      const status = record(await ingest(page, message)).status;
      if (!["accepted", "duplicate", "invalid", "conflict"].includes(String(status))) retry = true;
    } catch {
      retry = true;
    }
  }
  // Replaying the whole batch is safe: event ids deduplicate accepted messages.
  return retry ? externalResponse(503, "retry") : externalResponse(200, "processed");
}

type SendOutcome = "sent" | "retry" | "failed";
async function postMessengerText(page: MessengerPage, version: string, psid: string, text: string, fetcher: typeof fetch): Promise<SendOutcome> {
  let response: Response;
  try {
    response = await fetcher(`https://graph.facebook.com/${version}/${page.pageId}/messages`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${page.pageToken}` },
      body: JSON.stringify({ recipient: { id: psid }, messaging_type: "RESPONSE", message: { text: Array.from(text).slice(0, 2000).join("") } }),
      redirect: "error", signal: AbortSignal.timeout(15_000),
    });
  } catch {
    // The request may have reached Meta; a retry could duplicate the reply.
    return "failed";
  }
  if (response.status === 429 || response.status >= 500) return "retry";
  if (!response.ok) return "failed";
  try {
    return typeof record(await response.json()).message_id === "string" ? "sent" : "failed";
  } catch {
    return "failed";
  }
}

export async function sendNextMessengerReply(page: MessengerPage, version: string, rpc: Rpc, fetcher: typeof fetch = fetch) {
  if (!/^v\d{1,3}\.\d{1,2}$/.test(version)) return "unavailable";
  const channel = { p_channel: page.channelId, p_digest: messengerChannelDigest(page) };
  const claim = record(await rpc("service360_external_delivery", { ...channel, p_action: "claim", p_delivery: null, p_lease: null, p_outcome: null }));
  if (claim.status !== "leased") return claim.status === "empty" ? "empty" : "unavailable";
  const { deliveryId, leaseToken, threadId, body } = claim;
  if (!isService360Id(deliveryId) || !isService360Id(leaseToken) || typeof threadId !== "string" || typeof body !== "string") return "unavailable";
  let outcome: SendOutcome = "failed";
  try {
    outcome = await postMessengerText(page, version, openMessengerThread(threadId, page), body, fetcher);
  } catch {
    outcome = "failed";
  }
  const ack = record(await rpc("service360_external_delivery", { ...channel, p_action: "ack", p_delivery: deliveryId, p_lease: leaseToken, p_outcome: outcome }));
  return ack.status === "acknowledged" || ack.status === "duplicate" ? outcome : "unavailable";
}
