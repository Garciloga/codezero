import { createAdminSupabase } from "../../../../lib/admin";
import { externalResponse, readExternalBody } from "../../../../lib/service360/external-ingress";
import { handleResendServiceWebhook, parseResendConfig, resendEventRpc, resendChannelDigest } from "../../../../lib/service360/resend";

import { receiveResendAttachments } from "../../../../lib/service360/resend-attachments";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const config = parseResendConfig(process.env.SERVICE360_RESEND_CONFIG);
    const receivingKey = process.env.SERVICE360_RESEND_RECEIVING_KEY;
    if (!config || !receivingKey) return externalResponse(503, "temporarily_unavailable");
    let client: ReturnType<typeof createAdminSupabase> | undefined;
    return handleResendServiceWebhook(request, config, async (id) => {
      const response = await fetch(`https://api.resend.com/emails/receiving/${id}`, {
        headers: { Authorization: `Bearer ${receivingKey}` },
        redirect: "error",
        signal: AbortSignal.timeout(10_000),
      });
      if (!response.ok) throw new Error("SERVICE360_RESEND_RECEIVING");
      const raw = await readExternalBody(response, 512 * 1024);
      return raw === null ? null : JSON.parse(raw);
    }, async (event) => {
      client ??= createAdminSupabase();
      const { name, parameters } = resendEventRpc(event);
      const { data, error } = await client.rpc(name, parameters);
      if (error) throw new Error("SERVICE360_RESEND_DATABASE");
      return data;
    }, async (event, emailId) => {
      const hosts = (process.env.SERVICE360_RESEND_ATTACHMENT_HOSTS ?? "").split(",").map((host) => host.trim().toLowerCase()).filter(Boolean);
      await receiveResendAttachments(emailId, receivingKey, hosts, async (file) => {
        client ??= createAdminSupabase();
        const { data, error } = await client.rpc("service360_store_inbound_attachment", {
          p_channel: event.account.channelId, p_digest: resendChannelDigest(event.account),
          p_event: event.eventId, p_id: file.id, p_filename: file.filename, p_payload: file.payload,
        });
        if (error) throw new Error("SERVICE360_ATTACHMENT_DATABASE");
        return data;
      });
    });
  } catch {
    return externalResponse(503, "temporarily_unavailable");
  }
}
