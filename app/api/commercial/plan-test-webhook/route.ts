import Stripe from "stripe";
import { createAdminSupabase } from "../../../../lib/admin";
import { planTestCheckoutEnabled } from "../../../../lib/commercial/plan-test-checkout-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const noStore = { "Cache-Control": "private, no-store, max-age=0" } as const;
const reject = (status: number, error: string) => Response.json({ error }, { status, headers: noStore });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Dedicated Stripe TEST webhook for Garciloga plan subscriptions. The production billing webhook
 * (/api/stripe/webhook) is untouched. STRIPE-SIGNATURE covers the raw body; live events are refused.
 */
export async function POST(req: Request) {
  if (!planTestCheckoutEnabled()) return reject(404, "PLAN_TEST_WEBHOOK_DISABLED");
  const signature = req.headers.get("stripe-signature");
  const key = process.env.STRIPE_TEST_SECRET_KEY, secret = process.env.GARCILOGA_PLAN_STRIPE_TEST_WEBHOOK_SECRET;
  if (!signature || !key?.startsWith("sk_test_") || !secret?.startsWith("whsec_")) return reject(400, "TEST_WEBHOOK_AUTH_REQUIRED");
  const raw = await req.text().catch(() => null);
  if (raw === null || Buffer.byteLength(raw, "utf8") > 262144) return reject(413, "EVENT_TOO_LARGE");
  const stripe = new Stripe(key);
  let event: Stripe.Event;
  try { event = stripe.webhooks.constructEvent(raw, signature, secret); } catch { return reject(400, "INVALID_STRIPE_SIGNATURE"); }
  if (event.livemode) return reject(400, "LIVE_EVENT_FORBIDDEN");

  let orderId: string | undefined, subscriptionId: string | undefined, status: "paid" | "canceled" | "payment_failed" | undefined;
  let periodEnd: string | null = null;
  try {
    if (event.type === "checkout.session.completed") {
      const s = event.data.object as Stripe.Checkout.Session;
      if (s.metadata?.kind !== "garciloga_plan" || s.mode !== "subscription" || s.payment_status !== "paid") return Response.json({ ignored: true }, { headers: noStore });
      orderId = s.metadata.order_id; subscriptionId = typeof s.subscription === "string" ? s.subscription : s.subscription?.id; status = "paid";
    } else if (event.type === "customer.subscription.updated" || event.type === "customer.subscription.deleted" || event.type === "invoice.payment_failed") {
      const sub = event.type === "invoice.payment_failed"
        ? await (async () => { const inv = event.data.object as Stripe.Invoice & { subscription?: string | { id: string } };
            const id = typeof inv.subscription === "string" ? inv.subscription : inv.subscription?.id; return id ? stripe.subscriptions.retrieve(id) : null; })()
        : (event.data.object as Stripe.Subscription);
      if (!sub || sub.metadata?.kind !== "garciloga_plan") return Response.json({ ignored: true }, { headers: noStore });
      orderId = sub.metadata.order_id; subscriptionId = sub.id;
      status = event.type === "customer.subscription.deleted" || sub.status === "canceled" ? "canceled"
        : event.type === "invoice.payment_failed" || ["past_due", "unpaid", "incomplete_expired"].includes(sub.status) ? "payment_failed"
        : ["active", "trialing"].includes(sub.status) ? "paid" : undefined;
      if (!status) return Response.json({ ignored: true }, { headers: noStore });
    } else return Response.json({ ignored: true }, { headers: noStore });

    if (!orderId || !UUID.test(orderId) || !subscriptionId) return reject(400, "PLAN_EVENT_INCOMPLETE");
    if (status === "paid") {
      const sub = await stripe.subscriptions.retrieve(subscriptionId);
      const end = (sub as unknown as { current_period_end?: number }).current_period_end ?? sub.items?.data?.[0]?.current_period_end;
      periodEnd = end ? new Date(end * 1000).toISOString() : null;
    }
    const { data, error } = await createAdminSupabase().rpc("commercial_plan_test_apply", {
      p_event: event.id, p_type: event.type, p_order: orderId, p_subscription: subscriptionId, p_status: status, p_period_end: periodEnd,
    });
    if (error) throw error;
    return Response.json(data, { headers: noStore });
  } catch {
    // Not acknowledged: Stripe retries; the event ledger keeps processing idempotent.
    return new Response("PLAN_EVENT_NOT_RECONCILED", { status: 503, headers: { ...noStore, "Retry-After": "60" } });
  }
}
