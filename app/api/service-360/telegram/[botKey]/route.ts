import { createAdminSupabase } from "../../../../../lib/admin";
import { externalResponse } from "../../../../../lib/service360/external-ingress";
import { handleTelegramWebhook, parseTelegramConfig, telegramChannelDigest } from "../../../../../lib/service360/telegram";

export const runtime = "nodejs";

export async function POST(request: Request, { params }: { params: Promise<{ botKey: string }> }) {
  const { botKey } = await params;
  let bot;
  try {
    bot = parseTelegramConfig(process.env.SERVICE360_TELEGRAM_CONFIG).get(botKey);
  } catch {
    return externalResponse(503, "temporarily_unavailable");
  }
  return handleTelegramWebhook(request, bot, async (account, message) => {
    const { data, error } = await createAdminSupabase().rpc("service360_receive_external", {
      p_channel: account.channelId, p_digest: telegramChannelDigest(account), p_event: message.eventId,
      p_thread: message.threadId, p_subject: message.subject, p_body: message.body,
    });
    if (error) throw new Error("SERVICE360_TELEGRAM_DATABASE");
    return data;
  });
}
