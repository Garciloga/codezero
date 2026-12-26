import { createAdminSupabase } from "../../../../../lib/admin";
import { externalResponse } from "../../../../../lib/service360/external-ingress";
import { handleTwilioCall, parseTwilioConfig, twilioChannelDigest } from "../../../../../lib/service360/twilio";

export const runtime = "nodejs";

export async function POST(request: Request, context: { params: Promise<{ account: string }> }) {
  try {
    const { account } = await context.params;
    const settings = parseTwilioConfig(process.env.SERVICE360_TWILIO_CONFIG).get(account);
    return handleTwilioCall(request, settings, async (channel, call) => {
      const { data, error } = await createAdminSupabase().rpc("service360_receive_twilio_call", {
        p_channel: channel.channelId, p_digest: twilioChannelDigest(channel), p_reference: call.reference,
        p_direction: call.direction, p_outcome: call.outcome, p_duration: call.duration,
      });
      if (error) throw new Error("SERVICE360_TWILIO_UNAVAILABLE");
      return data;
    });
  } catch {
    return externalResponse(503, "temporarily_unavailable");
  }
}
