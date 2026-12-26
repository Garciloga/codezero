import { externalChannelCredential, externalResponse, isExternalJson, readExternalBody } from "./external-ingress.ts";
import { isOption, isService360Id } from "./values.ts";

const OUTCOMES = ["sent", "retry", "failed"] as const;
type DeliveryCommand = { action: "claim" } |
  { action: "ack"; deliveryId: string; leaseToken: string; outcome: typeof OUTCOMES[number] };
type Dispatch = (channelId: string, digest: string, command: DeliveryCommand) => Promise<unknown>;

function parseCommand(value: unknown): DeliveryCommand | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const { action, deliveryId, leaseToken, outcome } = value as Record<string, unknown>;
  const fields = Object.keys(value).length;
  if (action === "claim" && fields === 1) return { action };
  if (action === "ack" && fields === 4 && isService360Id(deliveryId) && isService360Id(leaseToken) && isOption(OUTCOMES, outcome)) {
    return { action, deliveryId, leaseToken, outcome };
  }
  return null;
}

export async function handleExternalDelivery(request: Request, channelId: string, dispatch: Dispatch) {
  const digest = externalChannelCredential(request, channelId);
  if (!digest) return externalResponse(401, "unauthorized");
  if (!isExternalJson(request)) return externalResponse(415, "unsupported_media_type");
  let command: DeliveryCommand | null;
  try {
    const text = await readExternalBody(request, 4096);
    if (text === null) return externalResponse(413, "body_too_large");
    command = parseCommand(JSON.parse(text));
  } catch {
    return externalResponse(400, "invalid");
  }
  if (!command) return externalResponse(400, "invalid");

  try {
    const value = await dispatch(channelId, digest, command);
    if (typeof value === "object" && value !== null) {
      const { status, deliveryId, leaseToken, leaseUntil, threadId, body, attempt } = value as Record<string, unknown>;
      switch (status) {
        case "empty": return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
        case "acknowledged":
        case "duplicate": return externalResponse(200, status);
        case "unauthorized": return externalResponse(401, status);
        case "invalid": return externalResponse(400, status);
        case "conflict": return externalResponse(409, status);
        case "rate_limited": return externalResponse(429, status);
        case "leased":
          if (isService360Id(deliveryId) && isService360Id(leaseToken) && typeof leaseUntil === "string" &&
              typeof threadId === "string" && typeof body === "string" && typeof attempt === "number") {
            return Response.json({ status, deliveryId, leaseToken, leaseUntil, threadId, body, attempt },
              { headers: { "Cache-Control": "no-store" } });
          }
      }
    }
  } catch {
    // Provider-facing responses never expose internal database messages.
  }
  return externalResponse(503, "temporarily_unavailable");
}
