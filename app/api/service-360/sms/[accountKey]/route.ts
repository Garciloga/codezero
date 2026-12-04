import { createAdminSupabase } from "../../../../../lib/admin";
import { externalResponse } from "../../../../../lib/service360/external-ingress";
import { handleSmsWebhook, parseSmsConfig, smsChannelDigest } from "../../../../../lib/service360/twilio-sms";

export const runtime = "nodejs";

export async function POST(request: Request, { params }: { params: Promise<{ accountKey: string }> }) {
  const { accountKey } = await params;
  let account;
  try { account = parseSmsConfig(process.env.SERVICE360_TWILIO_SMS_CONFIG).get(accountKey); }
  catch { return externalResponse(503, "temporarily_unavailable"); }
  return handleSmsWebhook(request, account, async (target, message) => {
    const { data, error } = await createAdminSupabase().rpc("service360_receive_external", {
      p_channel: target.channelId, p_digest: smsChannelDigest(target), p_event: message.eventId,
      p_thread: message.threadId, p_subject: message.subject, p_body: message.body,
    });
    if (error) throw new Error("SERVICE360_SMS_DATABASE");
    return data;
  });
}
