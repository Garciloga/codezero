import { createHash } from "node:crypto";
import { isService360Id } from "./values.ts";

const MAX_BODY_BYTES = 64 * 1024;
const EVENT_ID = /^[a-z0-9_.:-]{1,128}$/i;
const TOKEN = /^Bearer (s360_[a-f0-9]{64})$/i;

type ExternalEvent = { eventId: string; threadId: string; subject: string; body: string };
type Delivery = ExternalEvent & { channelId: string; digest: string };
type Ingest = (delivery: Delivery) => Promise<unknown>;

function reply(status: number, code: string, ticketId?: string) {
  const headers = new Headers({ "Cache-Control": "no-store" });
  if (status === 429) headers.set("Retry-After", "60");
  if (status === 401) headers.set("WWW-Authenticate", 'Bearer realm="service360"');
  return Response.json({ status: code, ...(ticketId ? { ticketId } : {}) }, { status, headers });
}

async function readBounded(request: Request) {
  const length = request.headers.get("content-length");
  if (length && (!/^\d+$/.test(length) || Number(length) > MAX_BODY_BYTES)) return null;
  const reader = request.body?.getReader();
  if (!reader) return "";
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let bytes = 0;
  let text = "";
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) return text + decoder.decode();
      bytes += value.byteLength;
      if (bytes > MAX_BODY_BYTES) {
        await reader.cancel();
        return null;
      }
      text += decoder.decode(value, { stream: true });
    }
  } finally {
    reader.releaseLock();
  }
}

function parseEvent(payload: unknown): ExternalEvent | null {
  if (typeof payload !== "object" || payload === null || Array.isArray(payload)) return null;
  const fields = payload as Record<string, unknown>;
  if (Object.keys(fields).length !== 4) return null;
  const { eventId, threadId, subject, body } = fields;
  if (typeof eventId !== "string" || !EVENT_ID.test(eventId) ||
      typeof threadId !== "string" || !EVENT_ID.test(threadId) ||
      typeof subject !== "string" || typeof body !== "string") return null;
  const trimmed = { subject: subject.trim(), body: body.trim() };
  if (!trimmed.subject || trimmed.subject.length > 200 || !trimmed.body || trimmed.body.length > 8000 ||
      /[\u0000\uD800-\uDFFF]/u.test(trimmed.subject) || /[\u0000\uD800-\uDFFF]/u.test(trimmed.body)) return null;
  return { eventId, threadId, ...trimmed };
}

export async function handleExternalIngress(request: Request, channelId: string, ingest: Ingest) {
  const token = TOKEN.exec(request.headers.get("authorization") ?? "")?.[1];
  if (!isService360Id(channelId) || !token) return reply(401, "unauthorized");
  const type = request.headers.get("content-type")?.split(";", 1)[0].trim().toLowerCase();
  if (type !== "application/json") return reply(415, "unsupported_media_type");
  let event: ExternalEvent | null;
  try {
    const raw = await readBounded(request);
    if (raw === null) return reply(413, "body_too_large");
    event = parseEvent(JSON.parse(raw));
  } catch {
    return reply(400, "invalid");
  }
  if (!event) return reply(400, "invalid");

  try {
    const result = await ingest({ ...event, channelId, digest: createHash("sha256").update(token).digest("hex") });
    if (typeof result === "object" && result !== null && "status" in result) {
      switch (result.status) {
        case "accepted":
        case "duplicate":
          if ("ticketId" in result && isService360Id(result.ticketId)) {
            return reply(result.status === "accepted" ? 201 : 200, result.status, result.ticketId);
          }
          break;
        case "unauthorized": return reply(401, "unauthorized");
        case "invalid": return reply(400, "invalid");
        case "conflict": return reply(409, "conflict");
        case "rate_limited": return reply(429, "rate_limited");
      }
    }
  } catch {
    // Do not include database errors or submitted customer content in the response.
  }
  return reply(503, "temporarily_unavailable");
}
