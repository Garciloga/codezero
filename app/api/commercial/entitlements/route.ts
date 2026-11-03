import { commercialActor } from "../../../../lib/commercial-route-auth";
export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  const org = new URL(req.url).searchParams.get("organization");
  const a = await commercialActor(req, org, false, false); if ("error" in a) return a.error;
  // RLS limita las filas a la empresa del miembro.
  const [ent, seats] = await Promise.all([
    a.supabase.from("organization_module_entitlements").select("entitlement_key,seat_limit,valid_until,active").eq("organization_id", a.org).eq("active", true),
    a.supabase.from("organization_module_seats").select("entitlement_key").eq("organization_id", a.org).eq("user_id", a.user.id),
  ]);
  if (ent.error || seats.error) return Response.json({ error: "UNAVAILABLE" }, { status: 503 });
  const mine = new Set((seats.data ?? []).map(s => s.entitlement_key));
  return Response.json({ entitlements: (ent.data ?? []).map(e => ({ key: e.entitlement_key, validUntil: e.valid_until, seatBased: e.seat_limit > 0, seatLimit: e.seat_limit, usable: e.seat_limit === 0 || mine.has(e.entitlement_key) })) }, { headers: { "Cache-Control": "no-store" } });
}
