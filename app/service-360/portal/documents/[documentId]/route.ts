import { createServerSupabase, getServerUser } from "../../../../../lib/supabase-server";
import { isService360Id } from "../../../../../lib/service360/values";

export async function GET(_request: Request, { params }: { params: Promise<{ documentId: string }> }) {
  const { documentId } = await params;
  const headers = { "Cache-Control": "private, no-store" };
  if (!isService360Id(documentId) || !(await getServerUser()).data.user) return new Response(null, { status: 404, headers });

  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc("service360_download_portal_document", { p_id: documentId }).maybeSingle();
  if (error) return new Response(null, { status: 503, headers });
  if (!data || typeof data !== "object" || !("payload" in data) || typeof data.payload !== "string") return new Response(null, { status: 404, headers });

  return new Response(new Uint8Array(Buffer.from(data.payload, "base64")), {
    headers: {
      ...headers,
      "Content-Type": "application/pdf",
      "Content-Disposition": 'attachment; filename="service-360.pdf"',
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "sandbox",
    },
  });
}
