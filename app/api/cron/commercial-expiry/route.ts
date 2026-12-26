import { timingSafeEqual } from "node:crypto";
import { createAdminSupabase } from "../../../../lib/admin";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
/** Retira y audita derechos vencidos. El acceso ya se niega en lectura (valid_until>now); esto deja rastro y libera asientos. */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET; const got = req.headers.get("authorization") ?? "";
  const want = `Bearer ${secret}`;
  if (!secret || got.length !== want.length || !timingSafeEqual(Buffer.from(got), Buffer.from(want))) return new Response("Unauthorized", { status: 401 });
  const { data, error } = await createAdminSupabase().rpc("commercial_expire_entitlements");
  if (error) return Response.json({ error: "EXPIRY_FAILED" }, { status: 500 });
  return Response.json({ changed: data });
}
