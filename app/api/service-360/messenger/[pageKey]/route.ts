import { createAdminSupabase } from "../../../../../lib/admin";
import { externalResponse } from "../../../../../lib/service360/external-ingress";
import { handleMessengerWebhook, messengerChannelDigest, parseMessengerConfig, verifyMessengerWebhook } from "../../../../../lib/service360/messenger";

export const runtime = "nodejs";

type Context = { params: Promise<{ pageKey: string }> };
function page(key: string) {
  return parseMessengerConfig(process.env.SERVICE360_MESSENGER_CONFIG).get(key);
}

export async function GET(request: Request, { params }: Context) {
  const { pageKey } = await params;
  try { return verifyMessengerWebhook(request, page(pageKey)); } catch { return externalResponse(503, "temporarily_unavailable"); }
}

export async function POST(request: Request, { params }: Context) {
  const { pageKey } = await params;
  let account;
  try { account = page(pageKey); } catch { return externalResponse(503, "temporarily_unavailable"); }
  return handleMessengerWebhook(request, account, async (target, message) => {
    const { data, error } = await createAdminSupabase().rpc("service360_receive_external", {
      p_channel: target.channelId, p_digest: messengerChannelDigest(target), p_event: message.eventId,
      p_thread: message.threadId, p_subject: message.subject, p_body: message.body,
    });
    if (error) throw new Error("SERVICE360_MESSENGER_DATABASE");
    return data;
  });
}
