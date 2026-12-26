import Stripe from "stripe";
import { createAdminSupabase } from "../../../../../lib/admin";

export const runtime = "nodejs";

/**
 * Webhook de créditos de Background Screening (STRIPE_SCREENING_WEBHOOK_SECRET). Acredita solo con pago
 * confirmado, una vez por sesión, tras conciliar orden, sesión, organización, importe y moneda.
 */
export async function POST(req: Request) {
  const secret = process.env.STRIPE_SCREENING_WEBHOOK_SECRET, key = process.env.STRIPE_SECRET_KEY;
  if (!secret || !key) return new Response("Not configured", { status: 503 });
  const stripe = new Stripe(key);
  const body = await req.text();
  let event: Stripe.Event;
  try { event = stripe.webhooks.constructEvent(body, req.headers.get("stripe-signature") ?? "", secret); }
  catch { return new Response("Invalid signature", { status: 400 }); }
  const admin = createAdminSupabase();
  try {
    if (event.type === "checkout.session.completed" || event.type === "checkout.session.async_payment_succeeded") {
      const session = event.data.object as Stripe.Checkout.Session;
      const orderId = session.metadata?.screening_credit_order;
      if (!orderId) return Response.json({ received: true, ignored: true });
      if (session.payment_status !== "paid") return Response.json({ received: true, pending: true });
      const { data: order } = await admin.from("screening_credit_orders").select("organization_id,client_id").eq("id", orderId).maybeSingle();
      if (!order || session.metadata?.organization_id !== order.organization_id || session.metadata?.client_id !== order.client_id)
        throw new Error("SCREENING_RECONCILIATION_MISMATCH");
      const pi = typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id ?? null;
      const { error } = await admin.rpc("screening_credit_order_paid", {
        p_order: orderId, p_session: session.id, p_payment_intent: pi, p_amount: session.amount_total ?? -1, p_currency: (session.currency ?? "").toUpperCase(),
      });
      if (error) throw error;
    } else if (event.type === "checkout.session.expired" || event.type === "checkout.session.async_payment_failed") {
      const session = event.data.object as Stripe.Checkout.Session;
      const orderId = session.metadata?.screening_credit_order;
      if (orderId) await admin.rpc("screening_credit_order_session", { p_order: orderId, p_session: null, p_status: event.type === "checkout.session.expired" ? "expired" : "cancelled" });
    } else if (event.type === "charge.refunded") {
      const charge = event.data.object as Stripe.Charge;
      if (!charge.refunded) return Response.json({ received: true, partial: true });
      const pi = typeof charge.payment_intent === "string" ? charge.payment_intent : charge.payment_intent?.id;
      if (pi) { const { error } = await admin.rpc("screening_credit_order_refunded", { p_payment_intent: pi }); if (error) throw error; }
    }
    return Response.json({ received: true });
  } catch {
    return new Response("Screening credit sync failed", { status: 500 });
  }
}
