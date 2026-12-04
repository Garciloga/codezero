import { createHash, createHmac } from "node:crypto";
import { verifyResendWebhook } from "../ops.ts";
import { externalResponse, isExternalJson, readExternalBody } from "./external-ingress.ts";
import { deriveRoutingKey, sealRouting, unsealRouting } from "./routing-seal.ts";
import { isService360Id } from "./values.ts";

const ADDRESS = /^[a-z0-9.!#$%&'*+=?^_`{|}~/-]+@[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?\.[a-z]{2,63}$/i;
const RFC_ID = /^<[^<>\s\u0000-\u001f\u007f]{1,250}>$/;
const THREAD = /^email:[a-f0-9]{32}$/;
const PURPOSE = "service360:resend:encryption:v1";
export const RESEND_RECEIPTS = {
  "email.sent": "sent", "email.delivery_delayed": "delayed", "email.delivered": "delivered",
  "email.bounced": "bounced", "email.complained": "complained", "email.failed": "failed",
  "email.suppressed": "suppressed",
} as const;

export type ResendAccount = {
  channelId: string; channelToken: string; mailbox: string; sendFrom: string; allowedSenders: string[];
};
type ResendConfig = { webhookSecret: string; routingKey: string; accounts: ResendAccount[] };
type Receipt = { kind: "receipt"; account: ResendAccount; deliveryId: string; messageHash: string | null; providerHash: string; state: typeof RESEND_RECEIPTS[keyof typeof RESEND_RECEIPTS] };
type Inbound = {
  kind: "message"; account: ResendAccount; eventId: string; threadId: string; replyThreadId: string | null;
  senderHash: string; envelope: string; messageHash: string | null; references: string[]; subject: string; body: string;
};
type ProcessEvent = (event: Inbound | Receipt) => Promise<unknown>;

export function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function mailboxAddress(input: unknown) {
  if (typeof input !== "string" || input.length > 512 || /[\r\n]/.test(input)) return null;
  const value = (/^[^<>]*<([^<>]+)>$/.exec(input.trim())?.[1] ?? input).trim().toLowerCase();
  return value.length <= 254 && ADDRESS.test(value) && !value.includes("..") ? value : null;
}

function threadAuthenticator(key: string, scope: string) {
  return createHmac("sha256", deriveRoutingKey(key, "service360:resend:thread:v1")).update(scope).digest("hex");
}
function sha256(value: string) { return createHash("sha256").update(value).digest("hex"); }
export function resendChannelDigest(account: ResendAccount) { return sha256(account.channelToken); }
export function resendProviderHash(id: string) { return sha256(id.toLowerCase()); }

export function parseResendConfig(raw: string | undefined): ResendConfig | null {
  if (!raw) return null;
  const { webhookSecret, routingKey, accounts } = asRecord(JSON.parse(raw));
  if (typeof webhookSecret !== "string" || !/^whsec_[A-Za-z0-9+/=]{24,160}$/.test(webhookSecret) ||
      typeof routingKey !== "string" || !/^[a-f0-9]{64}$/i.test(routingKey) || !Array.isArray(accounts) || !accounts.length) {
    throw new Error("SERVICE360_RESEND_CONFIG");
  }
  const mailboxes = new Set<string>();
  const channels = new Set<string>();
  const parsed = accounts.map((row): ResendAccount => {
    const { channelId, channelToken, mailbox, sendFrom, allowedSenders = [] } = asRecord(row);
    const to = mailboxAddress(mailbox);
    const from = mailboxAddress(sendFrom);
    if (!to || !from || to.split("@")[0].length > 31 || to.split("@")[0].includes("+") ||
        !isService360Id(channelId) || channels.has(channelId.toLowerCase()) || mailboxes.has(to) ||
        typeof channelToken !== "string" || !/^s360_[a-f0-9]{64}$/i.test(channelToken) || !Array.isArray(allowedSenders)) {
      throw new Error("SERVICE360_RESEND_CONFIG");
    }
    const allowed = allowedSenders.map(mailboxAddress);
    if (allowed.some((item) => item === null)) throw new Error("SERVICE360_RESEND_CONFIG");
    channels.add(channelId.toLowerCase());
    mailboxes.add(to);
    return { channelId: channelId.toLowerCase(), channelToken, mailbox: to, sendFrom: from, allowedSenders: allowed as string[] };
  });
  return { webhookSecret, routingKey, accounts: parsed };
}

function resolveMailbox(accounts: ResendAccount[], recipients: unknown) {
  if (!Array.isArray(recipients)) return null;
  const matches = new Map<string, { account: ResendAccount; alias: string | null }>();
  for (const address of recipients.map(mailboxAddress)) {
    if (!address) continue;
    for (const account of accounts) {
      const [local, domain] = account.mailbox.split("@");
      const [recipient, targetDomain] = address.split("@");
      const alias = recipient.startsWith(local + "+") ? recipient.slice(local.length + 1) : "";
      if (domain !== targetDomain || (recipient !== local && !/^[a-f0-9]{32}$/.test(alias))) continue;
      matches.set(address, { account, alias: alias ? "email:" + alias : null });
    }
  }
  return matches.size === 1 ? matches.values().next().value ?? null : null;
}

function header(headers: Record<string, unknown>, name: string) {
  const value = Object.entries(headers).find(([key]) => key.toLowerCase() === name)?.[1];
  return typeof value === "string" ? value.trim() : "";
}

// Conservative text extraction only: never return HTML for rendering or fetch remote resources.
export function resendHtmlText(input: unknown): string {
  if (typeof input !== "string" || input.length > 512 * 1024) return "";
  const tokens = /<!--[\s\S]*?-->|<![^>]*>|<\/?[a-z][a-z0-9:-]*(?:\s+(?:"[^"]*"|'[^']*'|[^'"<>])*)?\s*\/?>|[^<]+|</gi;
  const blocked = new Set(["script", "style", "head", "template", "iframe", "object", "svg", "math", "noscript", "title"]);
  const breaks = new Set(["p", "div", "br", "li", "tr", "td", "th", "blockquote", "h1", "h2", "h3", "h4", "hr"]);
  const hidden: string[] = [];
  const parts: string[] = [];
  for (const match of input.matchAll(tokens)) {
    const token = match[0];
    if (token.startsWith("<")) {
      if (token.startsWith("<!")) continue;
      const tag = /^<(\/?)([a-z][a-z0-9:-]*)/i.exec(token);
      if (!tag) return ""; // reject malformed markup rather than exposing its contents
      const name = tag[2].toLowerCase();
      if (tag[1]) {
        if (hidden.at(-1) === name) hidden.pop();
      } else if (blocked.has(name)) {
        hidden.push(name);
      }
      if (!hidden.length && breaks.has(name)) parts.push("\n");
      continue;
    }
    if (!hidden.length) parts.push(token.replace(/\s+/g, " "));
  }
  const entities: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
  return parts.join("").replace(/&(#x[0-9a-f]{1,6}|#[0-9]{1,7}|amp|lt|gt|quot|apos|nbsp);/gi, (full, code: string) => {
    if (!code.startsWith("#")) return entities[code.toLowerCase()] ?? full;
    const hex = code[1].toLowerCase() === "x";
    const point = Number.parseInt(code.slice(hex ? 2 : 1), hex ? 16 : 10);
    return point > 0 && point <= 0x10ffff && !(point >= 0xd800 && point <= 0xdfff) ? String.fromCodePoint(point) : "";
  }).replace(/[ \t]+\n/g, "\n").replace(/\n[ \t]+/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}

// Messages that carry only a PDF still open or update the ticket; the file itself
// is stored separately and the staff view lists it under this neutral marker.
export const ATTACHMENT_ONLY_BODY = "[PDF]";
function hasPdfAttachment(input: unknown) {
  return Array.isArray(input) && input.slice(0, 100).some((item) => {
    const { content_type, filename } = asRecord(item);
    return content_type === "application/pdf" && typeof filename === "string" && /\.pdf$/i.test(filename);
  });
}

function normalizeEmail(detail: Record<string, unknown>, emailId: string, resolved: NonNullable<ReturnType<typeof resolveMailbox>>, routingKey: string): Inbound | null {
  const from = mailboxAddress(detail.from);
  const { account, alias } = resolved;
  const headers = asRecord(detail.headers);
  const auto = header(headers, "auto-submitted").toLowerCase();
  if (!from || from === account.mailbox || from === account.sendFrom ||
      (account.allowedSenders.length && !account.allowedSenders.includes(from)) ||
      (auto && auto !== "no") || /^(bulk|list|junk)$/i.test(header(headers, "precedence")) ||
      header(headers, "return-path") === "<>") return null;
  const plain = typeof detail.text === "string" ? detail.text.replace(/\r\n?/g, "\n").trim() : "";
  const body = plain || resendHtmlText(detail.html) || (hasPdfAttachment(detail.attachments) ? ATTACHMENT_ONLY_BODY : "");
  if (!body || /[\u0000\uD800-\uDFFF]/u.test(body)) return null;
  const subject = (typeof detail.subject === "string" ? detail.subject : "").replace(/[\u0000-\u001f\u007f]+/g, " ").trim();
  const cleanSubject = Array.from(subject).slice(0, 195).join("").replace(/[\uD800-\uDFFF]/gu, "") || "Email";
  const messageId = typeof detail.message_id === "string" ? detail.message_id.trim() : header(headers, "message-id");
  const parent = [header(headers, "in-reply-to").slice(0, 500), header(headers, "references").slice(0, 4000)]
    .flatMap((value) => (value.match(/<[^<>]+>/g) ?? []).reverse()).filter((id) => RFC_ID.test(id)).slice(0, 16);
  const threadId = "email:" + threadAuthenticator(routingKey, `${account.channelId}:event:${emailId}`).slice(0, 32);
  const envelope = sealRouting(JSON.stringify({ to: from, parent: RFC_ID.test(messageId) ? messageId : null, subject: cleanSubject }),
    routingKey, PURPOSE, `${account.channelId}:${threadId}`);
  return { kind: "message", account, eventId: "resend:" + emailId.toLowerCase(), threadId, replyThreadId: alias,
    senderHash: threadAuthenticator(routingKey, `${account.channelId}:sender:${from}`),
    envelope, messageHash: RFC_ID.test(messageId) ? sha256(messageId) : null, references: [...new Set(parent.map(sha256))],
    subject: cleanSubject, body: Array.from(body).slice(0, 8000).join("") };
}

export function openEmailRouting(account: ResendAccount, routingKey: string, threadId: string, sealed: string) {
  if (!THREAD.test(threadId)) throw new Error("SERVICE360_RESEND_ROUTING");
  const { to, parent, subject } = asRecord(JSON.parse(unsealRouting(sealed, routingKey, PURPOSE, `${account.channelId}:${threadId}`)));
  if (!mailboxAddress(to) || typeof to !== "string" || to === account.mailbox || to === account.sendFrom ||
      typeof subject !== "string" || !subject || /[\r\n]/.test(subject)) throw new Error("SERVICE360_RESEND_ROUTING");
  const [local, domain] = account.mailbox.split("@");
  return { to, subject: /^re:/i.test(subject) ? subject : "Re: " + subject,
    replyTo: `${local}+${threadId.slice(6)}@${domain}`, parent: typeof parent === "string" && RFC_ID.test(parent) ? parent : null };
}

export function resendEventRpc(event: Inbound | Receipt) {
  const scope = { p_channel: event.account.channelId, p_digest: resendChannelDigest(event.account) };
  if (event.kind === "message") return {
    name: "service360_resend_receive",
    parameters: { ...scope, p_event: event.eventId, p_thread: event.threadId, p_reply_thread: event.replyThreadId,
      p_sender: event.senderHash, p_envelope: event.envelope, p_message_hash: event.messageHash,
      p_reference_hashes: event.references, p_subject: event.subject, p_body: event.body },
  };
  return {
    name: "service360_resend_receipt",
    parameters: { ...scope, p_delivery: event.deliveryId, p_hash: event.providerHash,
      p_state: event.state, p_message_hash: event.messageHash },
  };
}

export async function handleResendServiceWebhook(
  request: Request, config: ResendConfig, retrieve: (id: string) => Promise<unknown>, processEvent: ProcessEvent,
  afterAccepted?: (event: Inbound, emailId: string) => Promise<void>,
) {
  if (!isExternalJson(request)) return externalResponse(415, "unsupported_media_type");
  let raw: string | null;
  try { raw = await readExternalBody(request); } catch { return externalResponse(400, "invalid"); }
  if (raw === null) return externalResponse(413, "body_too_large");
  if (!verifyResendWebhook(config.webhookSecret, {
    id: request.headers.get("svix-id"), timestamp: request.headers.get("svix-timestamp"), signature: request.headers.get("svix-signature"),
  }, raw)) return externalResponse(403, "forbidden");

  let event: Record<string, unknown>;
  try { event = asRecord(JSON.parse(raw)); } catch { return externalResponse(400, "invalid"); }
  const data = asRecord(event.data);
  const id = data.email_id;
  if (!isService360Id(id)) return externalResponse(200, "ignored");
  try {
    let normalized: Inbound | Receipt | null = null;
    if (event.type === "email.received") {
      const recipient = resolveMailbox(config.accounts, data.to);
      if (!recipient) return externalResponse(200, "ignored");
      const detail = asRecord(await retrieve(id));
      const verifiedRecipient = resolveMailbox(config.accounts, detail.to);
      if (detail.id !== id || verifiedRecipient?.account !== recipient.account || verifiedRecipient.alias !== recipient.alias) {
        return externalResponse(200, "ignored");
      }
      normalized = normalizeEmail(detail, id, recipient, config.routingKey);
    } else if (typeof event.type === "string" && Object.hasOwn(RESEND_RECEIPTS, event.type)) {
      const tags = asRecord(data.tags);
      const account = config.accounts.find((candidate) => candidate.channelId === tags.service360_channel);
      const deliveryId = tags.service360_delivery;
      if (!account || !isService360Id(deliveryId)) return externalResponse(200, "ignored");
      const messageId = typeof data.message_id === "string" ? data.message_id.trim() : "";
      normalized = { kind: "receipt", account, deliveryId, messageHash: RFC_ID.test(messageId) ? sha256(messageId) : null,
        providerHash: resendProviderHash(id), state: RESEND_RECEIPTS[event.type as keyof typeof RESEND_RECEIPTS] };
    }
    if (!normalized) return externalResponse(200, "ignored");
    const result = await processEvent(normalized);
    if (normalized.kind === "message" && (result === "accepted" || result === "duplicate")) {
      await afterAccepted?.(normalized, id);
    }
    return ["accepted","duplicate","recorded","ignored","unauthorized","conflict","invalid"].includes(String(result))
      ? externalResponse(200, "processed") : externalResponse(503, "retry");
  } catch {
    return externalResponse(503, "retry");
  }
}
