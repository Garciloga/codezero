// Telegram Bot API adapter for Service 360°. Uses the generic external ingress and delivery queue:
// no Telegram identifiers are stored in clear; the chat id travels inside a deterministic sealed thread id.
import { createCipheriv, createDecipheriv, createHash, createHmac, timingSafeEqual } from "node:crypto";
import { deriveRoutingKey } from "./routing-seal.ts";
import { externalResponse, readExternalBody } from "./external-ingress.ts";
import { isService360Id } from "./values.ts";

const MAX_UPDATE_BYTES = 256 * 1024;
const PURPOSE = "service360:telegram:thread:v1";
const CHAT_ID = /^-?\d{1,20}$/;

export type TelegramBot = { key: string; secretToken: string; botToken: string; channelId: string; channelToken: string; routingKey: string };
export type TelegramMessage = { eventId: string; threadId: string; subject: string; body: string };
type Ingest = (bot: TelegramBot, message: TelegramMessage) => Promise<unknown>;
type Rpc = (name: string, parameters: Record<string, unknown>) => Promise<unknown>;

function record(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}
const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");

export function parseTelegramConfig(raw: string | undefined): Map<string, TelegramBot> {
  const bots = new Map<string, TelegramBot>();
  if (!raw) return bots;
  const rows = JSON.parse(raw);
  if (!Array.isArray(rows)) throw new Error("SERVICE360_TELEGRAM_CONFIG");
  const channels = new Set<string>();
  for (const row of rows) {
    const { key, secretToken, botToken, channelId, channelToken, routingKey } = record(row);
    if (typeof key !== "string" || !/^[a-zA-Z0-9_-]{1,64}$/.test(key) || bots.has(key) ||
        typeof secretToken !== "string" || !/^[A-Za-z0-9_-]{32,256}$/.test(secretToken) ||
        typeof botToken !== "string" || !/^\d{5,20}:[A-Za-z0-9_-]{30,64}$/.test(botToken) ||
        !isService360Id(channelId) || channels.has(channelId.toLowerCase()) ||
        typeof channelToken !== "string" || !/^s360_[a-f0-9]{64}$/i.test(channelToken) ||
        typeof routingKey !== "string" || !/^[a-f0-9]{64}$/i.test(routingKey)) throw new Error("SERVICE360_TELEGRAM_CONFIG");
    channels.add(channelId.toLowerCase());
    bots.set(key, { key, secretToken, botToken, channelId: channelId.toLowerCase(), channelToken, routingKey });
  }
  return bots;
}

export function telegramChannelDigest(bot: TelegramBot) { return sha256(bot.channelToken); }

// Deterministic AEAD: the nonce is derived from the chat id, so one chat always maps to one thread.
export function sealTelegramThread(chatId: string, bot: TelegramBot) {
  if (!CHAT_ID.test(chatId)) throw new Error("SERVICE360_TELEGRAM_CHAT");
  const key = deriveRoutingKey(bot.routingKey, PURPOSE);
  const nonce = createHmac("sha256", key).update(`${bot.channelId}:${chatId}`).digest().subarray(0, 12);
  const cipher = createCipheriv("aes-256-gcm", key, nonce);
  cipher.setAAD(Buffer.from(bot.channelId));
  const sealed = Buffer.concat([nonce, cipher.update(chatId, "utf8"), cipher.final(), cipher.getAuthTag()]);
  return "tg:" + sealed.toString("base64url");
}

export function openTelegramThread(threadId: string, bot: TelegramBot) {
  if (!/^tg:[A-Za-z0-9_-]{40,120}$/.test(threadId)) throw new Error("SERVICE360_TELEGRAM_THREAD");
  const payload = Buffer.from(threadId.slice(3), "base64url");
  const decipher = createDecipheriv("aes-256-gcm", deriveRoutingKey(bot.routingKey, PURPOSE), payload.subarray(0, 12));
  decipher.setAAD(Buffer.from(bot.channelId));
  decipher.setAuthTag(payload.subarray(-16));
  const chatId = Buffer.concat([decipher.update(payload.subarray(12, -16)), decipher.final()]).toString("utf8");
  if (!CHAT_ID.test(chatId)) throw new Error("SERVICE360_TELEGRAM_THREAD");
  return chatId;
}

function sameSecret(received: string | null, expected: string) {
  if (!received) return false;
  return timingSafeEqual(Buffer.from(sha256(received), "hex"), Buffer.from(sha256(expected), "hex"));
}

export function normalizeTelegramUpdate(update: unknown, bot: TelegramBot): TelegramMessage | null {
  const { update_id: updateId, message } = record(update);
  const { text, chat, from, date } = record(message);
  const { id: chatId, type } = record(chat);
  if (!Number.isSafeInteger(updateId) || (updateId as number) < 0 || typeof text !== "string" || type !== "private" ||
      record(from).is_bot === true || !Number.isSafeInteger(chatId) || typeof date !== "number") return null;
  const body = text.replace(/\r\n?/g, "\n").trim();
  if (!body || body.length > 4096 || /[\u0000\uD800-\uDFFF]/u.test(body) || body.startsWith("/start")) return null;
  const firstLine = body.split("\n")[0].replace(/[\u0000-\u001f\u007f]+/g, " ").trim();
  return {
    eventId: `telegram:${updateId}`,
    threadId: sealTelegramThread(String(chatId), bot),
    subject: Array.from(firstLine).slice(0, 80).join("") || "Telegram",
    body,
  };
}

export async function handleTelegramWebhook(request: Request, bot: TelegramBot | undefined, ingest: Ingest) {
  if (!bot || request.method !== "POST") return externalResponse(404, "not_found");
  if (!sameSecret(request.headers.get("x-telegram-bot-api-secret-token"), bot.secretToken)) return externalResponse(401, "unauthorized");
  if (!(request.headers.get("content-type") ?? "").toLowerCase().startsWith("application/json")) return externalResponse(415, "unsupported_media_type");
  let message: TelegramMessage | null;
  try {
    const raw = await readExternalBody(request, MAX_UPDATE_BYTES);
    if (raw === null) return externalResponse(413, "body_too_large");
    message = normalizeTelegramUpdate(JSON.parse(raw), bot);
  } catch {
    return externalResponse(400, "invalid");
  }
  // Unsupported updates are acknowledged so Telegram does not retry them.
  if (!message) return externalResponse(200, "ignored");
  try {
    const result = record(await ingest(bot, message));
    if (result.status === "accepted" || result.status === "duplicate") return externalResponse(200, String(result.status));
    if (result.status === "rate_limited") return externalResponse(429, "rate_limited");
    // Permanently unprocessable updates must not be retried by Telegram.
    if (result.status === "invalid" || result.status === "conflict") return externalResponse(200, "ignored");
  } catch {
    // Database details never reach the provider.
  }
  return externalResponse(503, "temporarily_unavailable");
}

type SendOutcome = "sent" | "retry" | "failed";
async function postTelegramText(bot: TelegramBot, chatId: string, text: string, fetcher: typeof fetch): Promise<SendOutcome> {
  let response: Response;
  try {
    response = await fetcher(`https://api.telegram.org/bot${bot.botToken}/sendMessage`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: Number(chatId), text: Array.from(text).slice(0, 4096).join(""), link_preview_options: { is_disabled: true } }),
      redirect: "error", signal: AbortSignal.timeout(15_000),
    });
  } catch {
    // The request may have reached Telegram; without idempotency keys a retry could duplicate the message.
    return "failed";
  }
  if (response.status === 429) return "retry";
  if (response.status >= 500) return "retry";
  if (!response.ok) return "failed";
  try {
    return record(await response.json()).ok === true ? "sent" : "failed";
  } catch {
    return "failed";
  }
}

export async function sendNextTelegramReply(bot: TelegramBot, rpc: Rpc, fetcher: typeof fetch = fetch) {
  const channel = { p_channel: bot.channelId, p_digest: telegramChannelDigest(bot) };
  const claim = record(await rpc("service360_external_delivery", { ...channel, p_action: "claim", p_delivery: null, p_lease: null, p_outcome: null }));
  if (claim.status !== "leased") return claim.status === "empty" ? "empty" : "unavailable";
  const { deliveryId, leaseToken, threadId, body } = claim;
  if (!isService360Id(deliveryId) || !isService360Id(leaseToken) || typeof threadId !== "string" || typeof body !== "string") return "unavailable";
  let outcome: SendOutcome = "failed";
  try {
    outcome = await postTelegramText(bot, openTelegramThread(threadId, bot), body, fetcher);
  } catch {
    outcome = "failed";
  }
  const ack = record(await rpc("service360_external_delivery", { ...channel, p_action: "ack", p_delivery: deliveryId, p_lease: leaseToken, p_outcome: outcome }));
  return ack.status === "acknowledged" || ack.status === "duplicate" ? outcome : "unavailable";
}
