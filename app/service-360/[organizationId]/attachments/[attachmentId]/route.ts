import { createServerSupabase, getServerUser } from "../../../../../lib/supabase-server";
import { isService360Id } from "../../../../../lib/service360/values";
import { pdfHasActiveContent } from "../../../../../lib/service360/pdf-safety";

export async function GET(request: Request, { params }: { params: Promise<{ organizationId: string; attachmentId: string }> }) {
  const { organizationId, attachmentId } = await params;
  const query = new URL(request.url).searchParams;
  const ticket = query.get("ticket");
  const channel = query.get("channel");
  const event = query.get("event");
  const headers = { "Cache-Control": "private, no-store" };
  if (!isService360Id(organizationId) || !isService360Id(attachmentId) ||
      !isService360Id(ticket) || !isService360Id(channel) || !event ||
      !/^resend:[0-9a-f-]{36}$/.test(event) || !(await getServerUser()).data.user)
    return new Response(null, { status: 404, headers });
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc("service360_read_inbound_attachment", {
    p_org: organizationId, p_ticket: ticket, p_channel: channel, p_event: event, p_id: attachmentId,
  }).maybeSingle();
  if (error) return new Response(null, { status: 503, headers });
  const payload = (data as { payload?: unknown } | null)?.payload;
  if (typeof payload !== "string") return new Response(null, { status: 404, headers });
  const binary = Buffer.from(payload, "base64");
  if (binary.length < 5 || binary.length > 524288 || binary.subarray(0,5).toString("ascii") !== "%PDF-" || pdfHasActiveContent(binary))
    return new Response(null, { status: 404, headers });
  return new Response(new Uint8Array(binary), { headers: {
    ...headers, "Content-Type": "application/pdf",
    "Content-Disposition": 'attachment; filename="service-360.pdf"',
    "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "sandbox",
  } });
}
