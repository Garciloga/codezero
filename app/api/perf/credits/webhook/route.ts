import Stripe from "stripe";
import { createAdminSupabase } from "../../../../../lib/admin";
import { PERF360_CREDIT_VALID_MONTHS, perf360Packages } from "../../../../../lib/perf/credits-server";

export const runtime = "nodejs";

/**
 * Webhook dedicado a créditos 360° (STRIPE_PERF360_WEBHOOK_SECRET). Emite créditos solo con pago confirmado,
 * idempotente por sesión (unique stripe_session_id); procesa reembolsos y expiraciones de checkout.
 */
export async function POST(req: Request) {
  const secret = process.env.STRIPE_PERF360_WEBHOOK_SECRET, key = process.env.STRIPE_SECRET_KEY;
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
      const orderId = session.metadata?.perf360_order;
      if (!orderId) return Response.json({ received: true, ignored: true });
      if (session.payment_status !== "paid") return Response.json({ received: true, pending: true });
      const { data: order } = await admin.from("perf_360_credit_orders").select("id,package_key,amount_cents,stripe_session_id,organization_id").eq("id", orderId).maybeSingle();
      // Conciliación: orden, sesión, organización e importe deben coincidir con lo cobrado.
      if (!order || (order.stripe_session_id && order.stripe_session_id !== session.id) ||
          session.metadata?.organization_id !== order.organization_id || session.amount_total !== Number(order.amount_cents))
        throw new Error("PERF360_RECONCILIATION_MISMATCH");
      const pkg = perf360Packages().find(p => p.key === order.package_key);
      if (!pkg) throw new Error("PERF360_UNKNOWN_PACKAGE");
      const pi = typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id ?? null;
      const { error } = await admin.rpc("perf_360_credit_issue", { p_order: order.id, p_session: session.id, p_payment_intent: pi, p_capacity: pkg.capacity, p_valid_months: PERF360_CREDIT_VALID_MONTHS });
      if (error) throw error;
    } else if (event.type === "checkout.session.expired" || event.type === "checkout.session.async_payment_failed") {
      const session = event.data.object as Stripe.Checkout.Session;
      if (session.metadata?.perf360_order)
        await admin.from("perf_360_credit_orders").update({ status: event.type === "checkout.session.expired" ? "expired" : "cancelled", updated_at: new Date().toISOString() })
          .eq("id", session.metadata.perf360_order).eq("status", "pending");
    } else if (event.type === "charge.refunded") {
      const charge = event.data.object as Stripe.Charge;
      if (!charge.refunded) return Response.json({ received: true, partial: true });
      const pi = typeof charge.payment_intent === "string" ? charge.payment_intent : charge.payment_intent?.id;
      if (!pi) return Response.json({ received: true, ignored: true });
      const { data: entry } = await admin.from("perf_360_credit_ledger").select("stripe_session_id").eq("stripe_payment_intent", pi).eq("entry_kind", "purchase").maybeSingle();
      if (entry?.stripe_session_id) {
        const { error } = await admin.rpc("perf_360_credit_refund", { p_session: entry.stripe_session_id });
        if (error) throw error;
      }
    }
    return Response.json({ received: true });
  } catch {
    return new Response("Perf360 credit sync failed", { status: 500 });
  }
}
