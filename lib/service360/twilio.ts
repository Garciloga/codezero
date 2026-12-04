import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { externalResponse, readExternalBody } from "./external-ingress.ts";
import { isService360Id } from "./values.ts";

const ACCOUNT_SID = /^AC[a-f\d]{32}$/i;
const CALL_SID = /^CA[a-f\d]{32}$/i;
const PHONE = /^\+[1-9]\d{7,14}$/;
type VoiceAccount = {
  accountSid: string; authToken: string; channelId: string; channelToken: string; number: string; callbackUrl: string;
};
type CallResult = { reference: string; direction: "inbound" | "outbound"; outcome: string; duration: number | null };

export function parseTwilioConfig(raw: string | undefined): Map<string, VoiceAccount> {
  if (!raw) return new Map();
  const config: unknown = JSON.parse(raw);
  const fail = () => { throw new Error("SERVICE360_TWILIO_CONFIG"); };
  if (!config || typeof config !== "object" || Array.isArray(config)) return fail();
  const accounts = new Map<string, VoiceAccount>();
  const channels = new Set<string>();
  const numbers = new Set<string>();
  for (const [key, value] of Object.entries(config)) {
    if (!value || typeof value !== "object" || !/^[a-z0-9_-]{1,64}$/.test(key)) return fail();
    const { accountSid, authToken, channelId, channelToken, number, callbackUrl } = value;
    if (typeof accountSid !== "string" || !ACCOUNT_SID.test(accountSid) ||
      typeof authToken !== "string" || !/^[a-f\d]{32}$/i.test(authToken) || !isService360Id(channelId) ||
      typeof channelToken !== "string" || !/^s360_[a-f\d]{64}$/i.test(channelToken) ||
      typeof number !== "string" || !PHONE.test(number) || typeof callbackUrl !== "string") return fail();
    const url = new URL(callbackUrl);
    const channelKey = channelId.toLowerCase();
    const numberKey = `${accountSid.toLowerCase()}:${number}`;
    if (url.protocol !== "https:" || url.username || url.password || url.hash || url.search ||
        url.pathname !== `/api/service-360/twilio/${key}` || channels.has(channelKey) || numbers.has(numberKey)) return fail();
    accounts.set(key, { accountSid, authToken, channelId: channelKey, channelToken, number, callbackUrl });
    channels.add(channelKey);
    numbers.add(numberKey);
  }
  return accounts;
}

// Twilio request validation: HMAC-SHA1 over the exact URL plus sorted form fields. Null means a malformed form.
export function twilioSignatureValid(authToken: string, url: string, fields: URLSearchParams, header: string | null) {
  const keys = [...fields.keys()].sort();
  if (keys.length > 80 || new Set(keys).size !== keys.length) return null;
  const expected = createHmac("sha1", authToken).update(url + keys.map((key) => key + fields.get(key)).join("")).digest();
  const signature = header ?? "";
  const provided = /^[a-zA-Z0-9+/]{27}=$/.test(signature) ? Buffer.from(signature, "base64") : null;
  return !!provided && timingSafeEqual(expected, provided);
}

export const twilioChannelDigest = (account: VoiceAccount) => createHash("sha256").update(account.channelToken).digest("hex");

function normalizedCall(fields: URLSearchParams, account: VoiceAccount): CallResult | null {
  const sid = fields.get("CallSid");
  const providerDirection = fields.get("Direction");
  const status = fields.get("CallStatus");
  const rawDuration = fields.get("CallDuration");
  const direction = providerDirection === "inbound" && fields.get("To") === account.number ? "inbound"
    : (providerDirection === "outbound-api" || providerDirection === "outbound-dial") &&
      fields.get("From") === account.number ? "outbound" : null;
  const outcome = status === "completed" ? "answered" : status === "failed" ? "failed"
    : status === "busy" || status === "no-answer" || status === "canceled" ? "missed" : null;
  const duration = rawDuration !== null && /^\d{1,5}$/.test(rawDuration) ? Number(rawDuration) : null;
  if (!sid || !CALL_SID.test(sid) || !direction || !outcome || (duration !== null && duration > 86400) ||
    (rawDuration !== null && duration === null) || (outcome === "answered" && duration === null)) return null;
  return { reference: createHash("sha256").update(`${account.accountSid}:${sid.toLowerCase()}`).digest("hex"),
    direction, outcome, duration };
}

export async function handleTwilioCall(request: Request, account: VoiceAccount | undefined,
  store: (account: VoiceAccount, call: CallResult) => Promise<unknown>) {
  if (!account) return externalResponse(404, "unavailable");
  if (request.headers.get("content-type")?.split(";", 1)[0].trim().toLowerCase() !== "application/x-www-form-urlencoded") {
    return externalResponse(415, "unsupported_media_type");
  }
  let fields: URLSearchParams;
  try {
    const body = await readExternalBody(request, 32 * 1024);
    if (body === null) return externalResponse(413, "body_too_large");
    fields = new URLSearchParams(body);
  } catch { return externalResponse(400, "invalid"); }
  const signed = twilioSignatureValid(account.authToken, account.callbackUrl, fields, request.headers.get("x-twilio-signature"));
  if (signed === null) return externalResponse(400, "invalid");
  if (!signed || fields.get("AccountSid") !== account.accountSid) {
    return externalResponse(403, "unauthorized");
  }
  if (["queued", "initiated", "ringing", "in-progress"].includes(fields.get("CallStatus") ?? "")) {
    return externalResponse(200, "ignored");
  }
  const call = normalizedCall(fields, account);
  if (!call) return externalResponse(400, "invalid");
  try {
    const reply = await store(account, call);
    const status = reply && typeof reply === "object" && "status" in reply ? reply.status : null;
    if (status === "accepted" || status === "duplicate") return externalResponse(200, status);
    if (status === "rate_limited") return externalResponse(429, status);
    if (status === "unauthorized") return externalResponse(403, status);
    if (status === "conflict") return externalResponse(409, status);
  } catch {
    // Provider retries transient storage failures.
  }
  return externalResponse(503, "temporarily_unavailable");
}
