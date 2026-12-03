import { createAdminSupabase } from "../../../../../lib/admin";
import { externalResponse } from "../../../../../lib/service360/external-ingress";
import { handleWhatsAppWebhook, parseWhatsAppConfig, verifyWhatsAppWebhook, whatsAppChannelDigest } from "../../../../../lib/service360/whatsapp";

export const runtime = "nodejs";

type Context = { params: Promise<{ appKey: string }> };

export async function GET(request: Request, { params }: Context) {
  try {
    const { appKey } = await params;
    return verifyWhatsAppWebhook(request, parseWhatsAppConfig(process.env.SERVICE360_WHATSAPP_CONFIG).get(appKey));
  } catch {
    return externalResponse(503, "temporarily_unavailable");
  }
}

export async function POST(request: Request, { params }: Context) {
  try {
    const { appKey } = await params;
    const app = parseWhatsAppConfig(process.env.SERVICE360_WHATSAPP_CONFIG).get(appKey);
    return handleWhatsAppWebhook(request, app, async (account, event) => {
      const client = createAdminSupabase();
      const channel = { p_channel: account.channelId, p_digest: whatsAppChannelDigest(account) };
      const { data, error } = event.kind === "message"
        ? await client.rpc("service360_whatsapp_receive", {
          ...channel, p_phone_number: account.phoneNumberId, p_event: event.eventId, p_thread: event.threadId,
          p_recipient: event.encryptedRecipient, p_body: event.body, p_received: event.timestamp,
        })
        : await client.rpc("service360_whatsapp_receipt", {
          ...channel, p_hash: event.messageId, p_state: event.status, p_observed: event.timestamp,
        });
      if (error) throw new Error("SERVICE360_WHATSAPP_UNAVAILABLE");
      return data;
    });
  } catch {
    return externalResponse(503, "temporarily_unavailable");
  }
}
