import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { isService360Id } from "./values.ts";
import { externalResponse, isExternalJson } from "./external-ingress.ts";

const MAX_WEBHOOK_BYTES = 1024 * 1024;
const META_ID = /^\d{1,32}$/;
const PHONE = /^[1-9]\d{4,14}$/;
const WAMID = /^wamid\.[A-Za-z0-9._+=/-]{1,480}$/;
export const WHATSAPP_STATUSES = ["sent", "delivered", "read", "failed"] as const;

export type WhatsAppAccount = { wabaId: string; phoneNumberId: string; channelId: string; channelToken: string };
type WhatsAppApp = { appSecret: string; verifyToken: string; routingKey: string; accounts: WhatsAppAccount[] };
type WhatsAppEvent =
  | { kind: "message"; eventId: string; threadId: string; encryptedRecipient: string; body: string; timestamp: string }
  | { kind: "receipt"; messageId: string; status: typeof WHATSAPP_STATUSES[number]; timestamp: string };
type ProcessEvent = (account: WhatsAppAccount, event: WhatsAppEvent) => Promise<unknown>;

function object(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function list(value: unknown): unknown[] { return Array.isArray(value) ? value : []; }

export function parseWhatsAppConfig(raw: string | undefined): Map<string, WhatsAppApp> {
  if (!raw) return new Map();
  const config = object(JSON.parse(raw));
  const apps = new Map<string, WhatsAppApp>();
  const numbers = new Set<string>();
  const channels = new Set<string>();
  for (const [key, unparsedApp] of Object.entries(config)) {
    const { appSecret, verifyToken, routingKey, accounts } = object(unparsedApp);
    if (!/^[a-zA-Z0-9_-]{1,64}$/.test(key) || typeof appSecret !== "string" || appSecret.length < 24 ||
        typeof verifyToken !== "string" || verifyToken.length < 24 || typeof routingKey !== "string" ||
        !/^[a-f0-9]{64}$/i.test(routingKey) || !Array.isArray(accounts) || !accounts.length) {
      throw new Error("SERVICE360_WHATSAPP_CONFIG");
    }
    const parsed = accounts.map((row): WhatsAppAccount => {
      const { wabaId, phoneNumberId, channelId, channelToken } = object(row);
      if (typeof wabaId !== "string" || !META_ID.test(wabaId) || typeof phoneNumberId !== "string" ||
          !META_ID.test(phoneNumberId) || !isService360Id(channelId) || typeof channelToken !== "string" ||
          !/^s360_[a-f0-9]{64}$/i.test(channelToken) || numbers.has(phoneNumberId) || channels.has(channelId.toLowerCase())) {
        throw new Error("SERVICE360_WHATSAPP_CONFIG");
      }
      numbers.add(phoneNumberId);
      channels.add(channelId.toLowerCase());
      return { wabaId, phoneNumberId, channelId: channelId.toLowerCase(), channelToken };
    });
    apps.set(key, { appSecret, verifyToken, routingKey, accounts: parsed });
  }
  return apps;
}

function sha256(value: string) { return createHash("sha256").update(value).digest("hex"); }
export function whatsAppChannelDigest(account: WhatsAppAccount) { return sha256(account.channelToken); }
export function whatsAppMessageHash(id: string) { return sha256(id); }
export function isWhatsAppMessageId(id: unknown): id is string { return typeof id === "string" && WAMID.test(id); }

function equal(left: string, right: string) {
  return timingSafeEqual(Buffer.from(sha256(left), "hex"), Buffer.from(sha256(right), "hex"));
}

function deriveKey(key: string, purpose: string) {
  return createHmac("sha256", Buffer.from(key, "hex")).update(purpose).digest();
}

function encryptRecipient(phone: string, key: string, scope: string) {
  const nonce = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", deriveKey(key, "service360:whatsapp:encryption:v1"), nonce);
  cipher.setAAD(Buffer.from(scope));
  return Buffer.concat([nonce, cipher.update(phone, "utf8"), cipher.final(), cipher.getAuthTag()]).toString("base64url");
}

export function decryptWhatsAppRecipient(encoded: string, key: string, channelId: string, threadId: string) {
  const payload = Buffer.from(encoded, "base64url");
  const decipher = createDecipheriv("aes-256-gcm", deriveKey(key, "service360:whatsapp:encryption:v1"), payload.subarray(0, 12));
  decipher.setAAD(Buffer.from(`${channelId}:${threadId}`));
  decipher.setAuthTag(payload.subarray(-16));
  const phone = Buffer.concat([decipher.update(payload.subarray(12, -16)), decipher.final()]).toString("utf8");
  if (!PHONE.test(phone)) throw new Error("SERVICE360_WHATSAPP_RECIPIENT");
  return phone;
}

function timestamp(value: unknown) {
  if (typeof value !== "string" || !/^\d{10}$/.test(value)) return null;
  return new Date(Number(value) * 1000).toISOString();
}

export function verifyWhatsAppWebhook(request: Request, app: WhatsAppApp | undefined) {
  const params = new URL(request.url).searchParams;
  const token = params.get("hub.verify_token");
  const challenge = params.get("hub.challenge");
  if (!app || params.get("hub.mode") !== "subscribe" || !token || !challenge ||
      !/^\d{1,64}$/.test(challenge) || !equal(token, app.verifyToken)) return externalResponse(403, "forbidden");
  return new Response(challenge, { headers: { "Content-Type": "text/plain", "Cache-Control": "no-store" } });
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
      if (size > MAX_WEBHOOK_BYTES) {
        await reader.cancel();
        return null;
      }
      chunks.push(item.value);
    }
  } finally {
    reader.releaseLock();
  }
}

function parseNotification(payload: unknown, app: WhatsAppApp) {
  const root = object(payload);
  if (root.object !== "whatsapp_business_account" || !Array.isArray(root.entry)) return null;
  const events: { account: WhatsAppAccount; event: WhatsAppEvent }[] = [];
  for (const entryValue of root.entry) {
    const entry = object(entryValue);
    for (const item of list(entry.changes)) {
      const change = object(item);
      if (change.field !== "messages") continue;
      const value = object(change.value);
      const meta = object(value.metadata);
      const account = app.accounts.find((candidate) => candidate.wabaId === entry.id && candidate.phoneNumberId === meta.phone_number_id);
      if (!account || value.messaging_product !== "whatsapp") continue;
      for (const raw of list(value.messages)) {
        const message = object(raw);
        const time = timestamp(message.timestamp);
        const { body } = object(message.text);
        if (message.type !== "text" || typeof message.from !== "string" || !PHONE.test(message.from) ||
            !isWhatsAppMessageId(message.id) || !time || typeof body !== "string" || !body.trim() ||
            body.trim().length > 8000 || /[\u0000\uD800-\uDFFF]/u.test(body)) continue;
        const threadId = "wa:" + createHmac("sha256", deriveKey(app.routingKey, "service360:whatsapp:thread:v1"))
          .update(`${account.channelId}:${message.from}`).digest("hex");
        const encryptedRecipient = encryptRecipient(message.from, app.routingKey, `${account.channelId}:${threadId}`);
        events.push({ account, event: { kind: "message", eventId: "wa:" + whatsAppMessageHash(message.id),
          threadId, encryptedRecipient, body: body.trim(), timestamp: time } });
      }
      for (const raw of list(value.statuses)) {
        const status = object(raw);
        const time = timestamp(status.timestamp);
        const kind = WHATSAPP_STATUSES.find((candidate) => candidate === status.status);
        if (!kind || !time || !isWhatsAppMessageId(status.id)) continue;
        events.push({ account, event: { kind: "receipt", status: kind, timestamp: time, messageId: whatsAppMessageHash(status.id) } });
      }
    }
  }
  return events;
}

export async function handleWhatsAppWebhook(request: Request, app: WhatsAppApp | undefined, processEvent: ProcessEvent) {
  const match = /^sha256=([a-f0-9]{64})$/i.exec(request.headers.get("x-hub-signature-256") ?? "");
  if (!app || !match) return externalResponse(403, "forbidden");
  if (!isExternalJson(request)) return externalResponse(415, "unsupported_media_type");
  let events: ReturnType<typeof parseNotification>;
  try {
    const bytes = await readBytes(request);
    if (!bytes) return externalResponse(413, "body_too_large");
    const expected = createHmac("sha256", app.appSecret).update(bytes).digest();
    if (!timingSafeEqual(expected, Buffer.from(match[1], "hex"))) return externalResponse(403, "forbidden");
    events = parseNotification(JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)), app);
  } catch {
    return externalResponse(400, "invalid");
  }
  if (!events) return externalResponse(400, "invalid");
  let retry = false;
  for (const { account, event } of events) {
    try {
      const result = await processEvent(account, event);
      if (!["accepted", "duplicate", "recorded", "invalid", "conflict", "unauthorized"].includes(String(result))) retry = true;
    } catch {
      retry = true;
    }
  }
  // A replay of the whole batch is safe after partial success.
  return retry ? externalResponse(503, "retry") : externalResponse(200, "processed");
}
