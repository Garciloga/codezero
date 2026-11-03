import { commercialActor, isUuid } from "../../../../lib/commercial-route-auth";
export const dynamic = "force-dynamic";
/** Asigna/libera asientos. El límite contratado y la pertenencia se validan en BD. */
export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const a = await commercialActor(req, body?.organizationId, true, true); if ("error" in a) return a.error;
  if (!isUuid(body?.userId) || typeof body?.entitlement !== "string" || !["assign", "release"].includes(body?.action)) return Response.json({ error: "INVALID_REQUEST" }, { status: 400 });
  const { error } = await a.supabase.rpc(body.action === "assign" ? "commercial_assign_seat" : "commercial_release_seat", { p_org: a.org, p_entitlement: body.entitlement, p_user: body.userId });
  if (error) { const code = /(SEAT_LIMIT_REACHED|NOT_A_MEMBER|NOT_CONTRACTED|NOT_SEAT_BASED|FORBIDDEN)/.exec(error.message)?.[1] ?? "SEAT_UPDATE_FAILED"; return Response.json({ error: code }, { status: code === "FORBIDDEN" ? 403 : 409 }); }
  return Response.json({ ok: true });
}
