import { getServerUser } from "../../../../lib/supabase-server";
import { createAdminSupabase, requireOwner } from "../../../../lib/admin";
import { clientDemoHref, DEMO_EXPIRY_HOURS } from "../../../../lib/client-demo-links";
import { trustedWorkspaceMutation } from "../../../../lib/workspace-sandbox";
import { consumeRateLimit } from "../../../../lib/rate-limit";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const headers = { "Cache-Control": "private, no-store" };
  if (!trustedWorkspaceMutation(request, process.env.NEXT_PUBLIC_APP_URL))
    return Response.json({ error: "ORIGIN_DENIED" }, { status: 403, headers });
  const { data: { user } } = await getServerUser();
  if (!user) return Response.json({ error: "UNAUTHENTICATED" }, { status: 401, headers });
  try { await requireOwner(user.id); }
  catch { return Response.json({ error: "FORBIDDEN" }, { status: 403, headers }); }

  let body: { label?: unknown; hours?: unknown };
  try {
    const raw = await request.text();
    if (raw.length > 2048) throw new Error("TOO_LARGE");
    body = JSON.parse(raw);
  } catch { return Response.json({ error: "INVALID_REQUEST" }, { status: 400, headers }); }

  const label = typeof body?.label === "string" ? body.label.trim() : "";
  const hours = body?.hours;
  if (label.length < 2 || label.length > 90 ||
      !DEMO_EXPIRY_HOURS.some(value => value === hours))
    return Response.json({ error: "INVALID_REQUEST" }, { status: 400, headers });

  try {
    const limit = await consumeRateLimit("demo-link-create:" + user.id, 20, 3600);
    if (!limit.allowed) return Response.json({ error: "RATE_LIMITED" }, { status: 429, headers });
  } catch { return Response.json({ error: "RATE_LIMIT_UNAVAILABLE" }, { status: 503, headers }); }

  const admin = createAdminSupabase();
  const expires_at = new Date(Date.now() + (hours as number) * 60 * 60 * 1000).toISOString();
  const { data, error } = await admin.from("client_demo_share_links")
    .insert({ label, expires_at, created_by: user.id })
    .select("id,label,created_at,expires_at,revoked_at,views")
    .single();
  if (error || !data) return Response.json({ error: "CREATE_FAILED" }, { status: 500, headers });

  return Response.json({ link: { ...data, href: clientDemoHref(data.id) } }, { status: 201, headers });
}
