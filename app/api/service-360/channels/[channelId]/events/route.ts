import { createAdminSupabase } from "../../../../../../lib/admin";
import { handleExternalIngress } from "../../../../../../lib/service360/external-ingress";

export const runtime = "nodejs";

export async function POST(request: Request, { params }: { params: Promise<{ channelId: string }> }) {
  const { channelId } = await params;
  return handleExternalIngress(request, channelId, async (delivery) => {
    const { data, error } = await createAdminSupabase().rpc("service360_receive_external", {
      p_channel: delivery.channelId,
      p_digest: delivery.digest,
      p_event: delivery.eventId,
      p_thread: delivery.threadId,
      p_subject: delivery.subject,
      p_body: delivery.body,
    });
    // A monthly plan limit is reported as 429 so the sender keeps the event and retries later.
    if (error?.message?.startsWith("SERVICE360_LIMIT_")) return { status: "rate_limited" };
    if (error) throw new Error("SERVICE360_INGRESS_UNAVAILABLE");
    return data;
  });
}
