import { createAdminSupabase } from "../../../../../lib/admin";
import { handleWebChannel } from "../../../../../lib/service360/web-channel";

export const runtime = "nodejs";

export async function POST(request: Request, { params }: { params: Promise<{ channelId: string }> }) {
  const { channelId } = await params;
  return handleWebChannel(request, channelId, async (input) => {
    const { data, error } = await createAdminSupabase().rpc("service360_web", input);
    if (error) throw new Error("SERVICE360_WEB_DATABASE");
    return data;
  });
}
