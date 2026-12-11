import { createAdminSupabase } from "../../../../../../lib/admin";
import { handleExternalDelivery } from "../../../../../../lib/service360/external-delivery";

export const runtime = "nodejs";

export async function POST(request: Request, { params }: { params: Promise<{ channelId: string }> }) {
  const { channelId } = await params;
  return handleExternalDelivery(request, channelId, async (id, digest, command) => {
    const ack = command.action === "ack" ? command : null;
    const { data, error } = await createAdminSupabase().rpc("service360_external_delivery", {
      p_channel: id, p_digest: digest, p_action: command.action,
      p_delivery: ack?.deliveryId ?? null, p_lease: ack?.leaseToken ?? null, p_outcome: ack?.outcome ?? null,
    });
    if (error) throw new Error("SERVICE360_DELIVERY_UNAVAILABLE");
    return data;
  });
}
