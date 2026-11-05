import { commercialActor, parseSelection } from "../../../../lib/commercial-route-auth";
import { commercialEnabled, commercialStripe, createCommercialCheckout } from "../../../../lib/commercial-billing-server";
import { createAdminSupabase } from "../../../../lib/admin";
import { consumeRateLimit } from "../../../../lib/rate-limit";
export const dynamic = "force-dynamic";
export async function POST(req: Request) {
  if (!commercialEnabled()) return Response.json({ error: "COMMERCIAL_V1_DISABLED" }, { status: 404 });
  const body = await req.json().catch(() => null);
  const a = await commercialActor(req, body?.organizationId, true, true); if ("error" in a) return a.error;
  const selection = parseSelection(body?.selection); if (!selection?.length) return Response.json({ error: "INVALID_SELECTION" }, { status: 400 });
  if (body?.termsAccepted !== true) return Response.json({ error: "TERMS_ACCEPTANCE_REQUIRED" }, { status: 400 });
  const rl = await consumeRateLimit(`commercial-checkout:${a.user.id}`, 10, 3600); if (!rl.allowed) return Response.json({ error: "RATE_LIMITED" }, { status: 429 });
  const appUrl = process.env.NEXT_PUBLIC_APP_URL; if (!appUrl) return Response.json({ error: "APP_URL_NOT_CONFIGURED" }, { status: 503 });
  try {
    const { stripe } = commercialStripe(); // Lanza LIVE_NOT_APPROVED fuera de Test Mode.
    const session = await createCommercialCheckout({ stripe, admin: createAdminSupabase(), org: a.org, userId: a.user.id, email: a.user.email ?? null, selection, appUrl, termsAccepted: true });
    return Response.json({ url: session.url });
  } catch (e) {
    const code = e instanceof Error ? e.message.split(":")[0] : "CHECKOUT_FAILED";
    const known = ["LIVE_NOT_APPROVED", "STRIPE_NOT_CONFIGURED", "INVALID_COMBINATION", "NOT_SELLABLE", "PRICE_NOT_CONFIGURED", "PRICE_MISMATCH", "USE_CHANGE_FLOW", "EMPTY_SELECTION", "INTERNAL_ORG_NO_CHARGE"];
    return Response.json({ error: known.includes(code) ? code : "CHECKOUT_FAILED" }, { status: known.includes(code) ? 409 : 502 });
  }
}
