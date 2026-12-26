import { getServerUser } from "../../../../../lib/supabase-server";
import { createAdminSupabase, requireOwner } from "../../../../../lib/admin";
import { isUuid, trustedWorkspaceMutation } from "../../../../../lib/workspace-sandbox";

export const dynamic = "force-dynamic";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const headers = { "Cache-Control": "private, no-store" };
  if (!trustedWorkspaceMutation(request, process.env.NEXT_PUBLIC_APP_URL))
    return Response.json({ error: "ORIGIN_DENIED" }, { status: 403, headers });
  const { data: { user } } = await getServerUser();
  if (!user) return Response.json({ error: "UNAUTHENTICATED" }, { status: 401, headers });
  try { await requireOwner(user.id); }
  catch { return Response.json({ error: "FORBIDDEN" }, { status: 403, headers }); }
  const { id } = await context.params;
  if (!isUuid(id)) return Response.json({ error: "INVALID_REQUEST" }, { status: 400, headers });
  const revoked_at = new Date().toISOString();
  const { data, error } = await createAdminSupabase()
    .from("client_demo_share_links")
    .update({ revoked_at, revoked_by: user.id })
    .eq("id", id).is("revoked_at", null)
    .select("id").maybeSingle();
  if (error) return Response.json({ error: "REVOKE_FAILED" }, { status: 500, headers });
  if (!data) return Response.json({ error: "ALREADY_REVOKED_OR_MISSING" }, { status: 409, headers });
  return Response.json({ revoked: true, id, revoked_at }, { headers });
}
