import { createHash } from "node:crypto";
import { externalResponse, isExternalJson, readExternalBody } from "./external-ingress.ts";
import { isService360Id } from "./values.ts";

const ACCESS_TOKEN = /^[a-f0-9]{64}$/;

type WebExchange = {
  p_channel: string;
  p_action: "send" | "read";
  p_thread: string;
  p_request: string | null;
  p_subject: string | null;
  p_body: string | null;
};

function textField(value: unknown, max: number) {
  if (typeof value !== "string" || /[\u0000\uD800-\uDFFF]/u.test(value)) return null;
  const trimmed = value.trim();
  return trimmed.length <= max ? trimmed : null;
}

export async function handleWebChannel(request: Request, channelId: string, exchange: (input: WebExchange) => Promise<unknown>) {
  if (!isService360Id(channelId)) return externalResponse(404, "unavailable");
  if (!isExternalJson(request)) return externalResponse(415, "unsupported_media_type");
  const origin = request.headers.get("origin");
  // Browsers report the external origin here even when Next.js sees a different
  // URL behind the proxy. Non-browser clients have no ambient credentials.
  const fetchSite = request.headers.get("sec-fetch-site");
  if (fetchSite === "cross-site" || fetchSite === "same-site" ||
      (fetchSite !== "same-origin" && origin && origin !== new URL(request.url).origin)) {
    return externalResponse(403, "forbidden");
  }
  const token = request.headers.get("authorization")?.replace(/^Bearer /, "");
  if (!token || !ACCESS_TOKEN.test(token)) return externalResponse(401, "unauthorized");

  let payload: Record<string, unknown>;
  try {
    const raw = await readExternalBody(request);
    if (raw === null) return externalResponse(413, "body_too_large");
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return externalResponse(400, "invalid");
    payload = parsed as Record<string, unknown>;
  } catch {
    return externalResponse(400, "invalid");
  }
  const { action, requestId } = payload;
  if (action !== "read" && action !== "send") return externalResponse(400, "invalid");
  const body = action === "send" ? textField(payload.body, 8000) : null;
  const subject = action === "send" ? textField(payload.subject, 200) : null;
  if (action === "send" && (!body || subject === null || !isService360Id(requestId))) return externalResponse(400, "invalid");
  try {
    const result = await exchange({
      p_channel: channelId,
      p_action: action,
      p_thread: createHash("sha256").update(`${channelId.toLowerCase()}:${token}`).digest("hex"),
      p_request: action === "send" ? requestId as string : null,
      p_subject: subject,
      p_body: body,
    });
    if (result && typeof result === "object" && "status" in result) {
      switch (result.status) {
        case "conversation":
          if (action === "read" && "incoming" in result && "replies" in result) {
            return Response.json({ status: "conversation", incoming: result.incoming, replies: result.replies },
              { headers: { "Cache-Control": "no-store" } });
          }
          break;
        case "accepted": return externalResponse(201, "accepted");
        case "duplicate": return externalResponse(200, "duplicate");
        case "empty": return externalResponse(200, "empty");
        case "unavailable": return externalResponse(404, "unavailable");
        case "expired": return externalResponse(410, "expired");
        case "invalid": return externalResponse(400, "invalid");
        case "conflict": return externalResponse(409, "conflict");
        case "rate_limited": return externalResponse(429, "rate_limited");
      }
    }
  } catch {
    // Request bodies and capability tokens are sensitive.
  }
  return externalResponse(503, "temporarily_unavailable");
}
