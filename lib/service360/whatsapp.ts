import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { deriveRoutingKey, sealRouting, unsealRouting } from "./routing-seal.ts";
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

const WHATSAPP_ENCRYPTION = "service360:whatsapp:encryption:v1";

export function decryptWhatsAppRecipient(encoded: string, key: string, channelId: string, threadId: string) {
  const phone = unsealRouting(encoded, key, WHATSAPP_ENCRYPTION, `${channelId}:${threadId}`);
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

const MEDIA_LABELS: Record<string, string> = {
  image: "Imagen", video: "Video", audio: "Audio", document: "Documento", sticker: "Sticker",
};
const MEDIA_ID = /^[A-Za-z0-9_-]{1,128}$/;
const clean = (value: unknown, max: number) =>
  typeof value === "string" && value.trim() && !/[\u0000]/u.test(value) ? value.trim().slice(0, max) : "";

/**
 * Converts a WhatsApp Cloud API message into the plain-text body stored in the
 * ticket. Media is described (type, caption, safe file name, Meta media ID);
 * the binary stays at Meta until the private download worker fetches it.
 */
export function describeWhatsAppMessage(raw: unknown): string | null {
  const message = object(raw);
  const type = typeof message.type === "string" ? message.type : "";
  if (type === "text") return typeof object(message.text).body === "string" ? String(object(message.text).body) : null;
  if (type in MEDIA_LABELS) {
    const media = object(message[type]);
    if (typeof media.id !== "string" || !MEDIA_ID.test(media.id)) return null;
    const voice = type === "audio" && media.voice === true;
    const label = voice ? "Nota de voz" : MEDIA_LABELS[type];
    const filename = clean(media.filename, 120).replace(/[\\/<>:"|?*]/g, "_");
    const parts = [`[${label}${filename ? ` · ${filename}` : ""}]`];
    const caption = clean(media.caption, 4000);
    if (caption) parts.push(caption);
    parts.push(`(media:${media.id})`);
    return parts.join(" ");
  }
  if (type === "location") {
    const location = object(message.location);
    const { latitude, longitude } = location;
    if (typeof latitude !== "number" || typeof longitude !== "number" || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return null;
    const label = [clean(location.name, 200), clean(location.address, 400)].filter(Boolean).join(" · ");
    return `[Ubicación] ${latitude.toFixed(6)}, ${longitude.toFixed(6)}${label ? ` · ${label}` : ""}`;
  }
  if (type === "interactive") {
    const interactive = object(message.interactive);
    const reply = object(interactive.button_reply ?? interactive.list_reply);
    const title = clean(reply.title, 200);
    return title ? `[Respuesta interactiva] ${title}` : null;
  }
  if (type === "button") {
    const text = clean(object(message.button).text, 200);
    return text ? `[Botón de plantilla] ${text}` : null;
  }
  return null;
}

/** Meta allows free-form replies only inside 24 h from the customer's last message. */
export function isWhatsAppServiceWindowOpen(lastCustomerMessageAt: Date | string, now = new Date()) {
  const last = new Date(lastCustomerMessageAt).getTime();
  return Number.isFinite(last) && now.getTime() - last >= 0 && now.getTime() - last < 24 * 60 * 60 * 1000;
}

/** Builds a Graph payload for a Meta-approved template; free text is never sent outside the window. */
export function buildWhatsAppTemplatePayload(to: string, name: string, language: string, parameters: string[] = []) {
  if (!PHONE.test(to) || !/^[a-z0-9_]{1,512}$/.test(name) || !/^[a-z]{2,3}(_[A-Z]{2})?$/.test(language) ||
      parameters.length > 20 || parameters.some((value) => typeof value !== "string" || !value.trim() || value.length > 1024)) return null;
  return {
    messaging_product: "whatsapp", recipient_type: "individual", to, type: "template",
    template: { name, language: { code: language },
      ...(parameters.length ? { components: [{ type: "body", parameters: parameters.map((text) => ({ type: "text", text })) }] } : {}) },
  };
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
        const body = describeWhatsAppMessage(message);
        if (typeof message.from !== "string" || !PHONE.test(message.from) ||
            !isWhatsAppMessageId(message.id) || !time || typeof body !== "string" || !body.trim() ||
            body.trim().length > 8000 || /[\u0000\uD800-\uDFFF]/u.test(body)) continue;
        const threadId = "wa:" + createHmac("sha256", deriveRoutingKey(app.routingKey, "service360:whatsapp:thread:v1"))
          .update(`${account.channelId}:${message.from}`).digest("hex");
        const encryptedRecipient = sealRouting(message.from, app.routingKey, WHATSAPP_ENCRYPTION, `${account.channelId}:${threadId}`);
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
