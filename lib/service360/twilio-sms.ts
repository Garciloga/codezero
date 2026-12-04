// Twilio SMS adapter for Service 360°. Uses the generic external ingress and delivery queue:
// the customer's phone number travels only inside a deterministic sealed thread id.
import { createCipheriv, createDecipheriv, createHash, createHmac } from "node:crypto";
import { deriveRoutingKey } from "./routing-seal.ts";
import { externalResponse, readExternalBody } from "./external-ingress.ts";
import { twilioSignatureValid } from "./twilio.ts";
import { isService360Id } from "./values.ts";

const ACCOUNT_SID = /^AC[a-f\d]{32}$/i;
const MESSAGE_SID = /^(SM|MM)[a-f\d]{32}$/i;
const PHONE = /^\+[1-9]\d{7,14}$/;
const PURPOSE = "service360:sms:thread:v1";

export type SmsAccount = {
  key: string; accountSid: string; authToken: string; number: string; callbackUrl: string;
  channelId: string; channelToken: string; routingKey: string;
};
export type SmsMessage = { eventId: string; threadId: string; subject: string; body: string };
type Ingest = (account: SmsAccount, message: SmsMessage) => Promise<unknown>;
type Rpc = (name: string, parameters: Record<string, unknown>) => Promise<unknown>;

const record = (value: unknown): Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");

export function parseSmsConfig(raw: string | undefined): Map<string, SmsAccount> {
  const accounts = new Map<string, SmsAccount>();
  if (!raw) return accounts;
  const config: unknown = JSON.parse(raw);
  const fail = (): never => { throw new Error("SERVICE360_TWILIO_SMS_CONFIG"); };
  if (!config || typeof config !== "object" || Array.isArray(config)) fail();
  const channels = new Set<string>(), numbers = new Set<string>();
  for (const [key, value] of Object.entries(config as object)) {
    const { accountSid, authToken, number, callbackUrl, channelId, channelToken, routingKey } = record(value);
    if (!/^[a-z0-9_-]{1,64}$/.test(key) || typeof accountSid !== "string" || !ACCOUNT_SID.test(accountSid) ||
        typeof authToken !== "string" || !/^[a-f\d]{32}$/i.test(authToken) ||
        typeof number !== "string" || !PHONE.test(number) || typeof callbackUrl !== "string" ||
        !isService360Id(channelId) || typeof channelToken !== "string" || !/^s360_[a-f\d]{64}$/i.test(channelToken) ||
        typeof routingKey !== "string" || !/^[a-f\d]{64}$/i.test(routingKey)) fail();
    const url = new URL(callbackUrl as string);
    const channelKey = (channelId as string).toLowerCase(), numberKey = `${(accountSid as string).toLowerCase()}:${number}`;
    if (url.protocol !== "https:" || url.username || url.password || url.hash || url.search ||
        url.pathname !== `/api/service-360/sms/${key}` || channels.has(channelKey) || numbers.has(numberKey)) fail();
    channels.add(channelKey);
    numbers.add(numberKey);
    accounts.set(key, { key, accountSid: accountSid as string, authToken: authToken as string, number: number as string,
      callbackUrl: callbackUrl as string, channelId: channelKey, channelToken: channelToken as string, routingKey: routingKey as string });
  }
  return accounts;
}

export const smsChannelDigest = (account: SmsAccount) => sha256(account.channelToken);

export function sealSmsThread(phone: string, account: SmsAccount) {
  if (!PHONE.test(phone)) throw new Error("SERVICE360_SMS_PHONE");
  const key = deriveRoutingKey(account.routingKey, PURPOSE);
  const nonce = createHmac("sha256", key).update(`${account.channelId}:${phone}`).digest().subarray(0, 12);
  const cipher = createCipheriv("aes-256-gcm", key, nonce);
  cipher.setAAD(Buffer.from(account.channelId));
  return "sms:" + Buffer.concat([nonce, cipher.update(phone, "utf8"), cipher.final(), cipher.getAuthTag()]).toString("base64url");
}

export function openSmsThread(threadId: string, account: SmsAccount) {
  if (!/^sms:[A-Za-z0-9_-]{40,120}$/.test(threadId)) throw new Error("SERVICE360_SMS_THREAD");
  const payload = Buffer.from(threadId.slice(4), "base64url");
  const decipher = createDecipheriv("aes-256-gcm", deriveRoutingKey(account.routingKey, PURPOSE), payload.subarray(0, 12));
  decipher.setAAD(Buffer.from(account.channelId));
  decipher.setAuthTag(payload.subarray(-16));
  const phone = Buffer.concat([decipher.update(payload.subarray(12, -16)), decipher.final()]).toString("utf8");
  if (!PHONE.test(phone)) throw new Error("SERVICE360_SMS_THREAD");
  return phone;
}

export function normalizeSms(fields: URLSearchParams, account: SmsAccount): SmsMessage | null {
  const sid = fields.get("MessageSid") ?? "", from = fields.get("From") ?? "", raw = fields.get("Body") ?? "";
  if (!MESSAGE_SID.test(sid) || fields.get("To") !== account.number || !PHONE.test(from) || from === account.number) return null;
  const body = raw.replace(/\r\n?/g, "\n").trim();
  if (!body || body.length > 1600 || /[\u0000\uD800-\uDFFF]/u.test(body)) return null;
  const firstLine = body.split("\n")[0].replace(/[\u0000-\u001f\u007f]+/g, " ").trim();
  return { eventId: "sms:" + sha256(`${account.accountSid}:${sid.toLowerCase()}`), threadId: sealSmsThread(from, account),
    subject: Array.from(firstLine).slice(0, 80).join("") || "SMS", body };
}

// An empty TwiML document: Twilio sends no automatic reply.
const twiml = () => new Response('<?xml version="1.0" encoding="UTF-8"?><Response/>',
  { status: 200, headers: { "Content-Type": "text/xml", "Cache-Control": "no-store" } });

export async function handleSmsWebhook(request: Request, account: SmsAccount | undefined, ingest: Ingest) {
  if (!account || request.method !== "POST") return externalResponse(404, "unavailable");
  if (request.headers.get("content-type")?.split(";", 1)[0].trim().toLowerCase() !== "application/x-www-form-urlencoded")
    return externalResponse(415, "unsupported_media_type");
  let fields: URLSearchParams;
  try {
    const body = await readExternalBody(request, 32 * 1024);
    if (body === null) return externalResponse(413, "body_too_large");
    fields = new URLSearchParams(body);
  } catch {
    return externalResponse(400, "invalid");
  }
  const signed = twilioSignatureValid(account.authToken, account.callbackUrl, fields, request.headers.get("x-twilio-signature"));
  if (signed === null) return externalResponse(400, "invalid");
  if (!signed || fields.get("AccountSid") !== account.accountSid) return externalResponse(403, "unauthorized");
  const message = normalizeSms(fields, account);
  // Media-only or malformed messages are acknowledged so Twilio does not retry them.
  if (!message) return twiml();
  try {
    const status = record(await ingest(account, message)).status;
    if (status === "accepted" || status === "duplicate" || status === "invalid" || status === "conflict") return twiml();
    if (status === "rate_limited") return externalResponse(429, "rate_limited");
  } catch {
    // Database details never reach the provider.
  }
  return externalResponse(503, "temporarily_unavailable");
}

type SendOutcome = "sent" | "retry" | "failed";
async function postSms(account: SmsAccount, to: string, text: string, fetcher: typeof fetch): Promise<SendOutcome> {
  let response: Response;
  try {
    response = await fetcher(`https://api.twilio.com/2010-04-01/Accounts/${account.accountSid}/Messages.json`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded",
        Authorization: "Basic " + Buffer.from(`${account.accountSid}:${account.authToken}`).toString("base64") },
      body: new URLSearchParams({ To: to, From: account.number, Body: Array.from(text).slice(0, 1600).join("") }).toString(),
      redirect: "error", signal: AbortSignal.timeout(15_000),
    });
  } catch {
    // The request may have reached Twilio; a retry could send the SMS twice.
    return "failed";
  }
  if (response.status === 429 || response.status >= 500) return "retry";
  if (!response.ok) return "failed";
  try {
    const { sid } = record(await response.json());
    return typeof sid === "string" && MESSAGE_SID.test(sid) ? "sent" : "failed";
  } catch {
    return "failed";
  }
}

export async function sendNextSmsReply(account: SmsAccount, rpc: Rpc, fetcher: typeof fetch = fetch) {
  const channel = { p_channel: account.channelId, p_digest: smsChannelDigest(account) };
  const claim = record(await rpc("service360_external_delivery", { ...channel, p_action: "claim", p_delivery: null, p_lease: null, p_outcome: null }));
  if (claim.status !== "leased") return claim.status === "empty" ? "empty" : "unavailable";
  const { deliveryId, leaseToken, threadId, body } = claim;
  if (!isService360Id(deliveryId) || !isService360Id(leaseToken) || typeof threadId !== "string" || typeof body !== "string") return "unavailable";
  let outcome: SendOutcome = "failed";
  try {
    outcome = await postSms(account, openSmsThread(threadId, account), body, fetcher);
  } catch {
    outcome = "failed";
  }
  const ack = record(await rpc("service360_external_delivery", { ...channel, p_action: "ack", p_delivery: deliveryId, p_lease: leaseToken, p_outcome: outcome }));
  return ack.status === "acknowledged" || ack.status === "duplicate" ? outcome : "unavailable";
}
