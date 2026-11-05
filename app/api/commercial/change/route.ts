import { commercialActor, parseSelection } from "../../../../lib/commercial-route-auth";
import { changeCommercialSubscription, commercialEnabled, commercialStripe } from "../../../../lib/commercial-billing-server";
import { createAdminSupabase } from "../../../../lib/admin";
export const dynamic = "force-dynamic";
/** Upgrade/downgrade/cancelación. Sin `confirm: true` solo devuelve vista previa (importe a cobrar hoy). */
export async function POST(req: Request) {
  if (!commercialEnabled()) return Response.json({ error: "COMMERCIAL_V1_DISABLED" }, { status: 404 });
  const body = await req.json().catch(() => null);
  const a = await commercialActor(req, body?.organizationId, true, true); if ("error" in a) return a.error;
  const target = parseSelection(body?.target); if (!target) return Response.json({ error: "INVALID_SELECTION" }, { status: 400 });
  if (body?.confirm === true && body?.termsAccepted !== true)
    return Response.json({ error: "TERMS_ACCEPTANCE_REQUIRED" }, { status: 400 });
  try {
    const { stripe } = commercialStripe();
    return Response.json(await changeCommercialSubscription({ stripe, admin: createAdminSupabase(), org: a.org, target, apply: body?.confirm === true, termsAccepted: body?.termsAccepted === true }));
  } catch (e) {
    const code = e instanceof Error ? e.message.split(":")[0] : "CHANGE_FAILED";
    return Response.json({ error: /^[A-Z_]+$/.test(code) ? code : "CHANGE_FAILED" }, { status: 409 });
  }
}
