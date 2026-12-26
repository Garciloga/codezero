import Stripe from "stripe";
import { NextResponse } from "next/server";
import { createServerSupabase } from "../../../../../lib/supabase-server";
import { createAdminSupabase } from "../../../../../lib/admin";
import { isTrustedBrowserRequest } from "../../../../../lib/security";
import { consumeRateLimit } from "../../../../../lib/rate-limit";
import { performanceReviewsEnabled } from "../../../../../lib/perf/feature";
import { perf360CheckoutMode, perf360Packages } from "../../../../../lib/perf/credits-server";

export const runtime = "nodejs";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Compra de un paquete grupal 360°. Precio = Price de Stripe configurado; los créditos se emiten solo en el webhook. */
export async function POST(req: Request) {
  if (!performanceReviewsEnabled()) return NextResponse.json({ error: "DISABLED" }, { status: 404 });
  if (!isTrustedBrowserRequest(req)) return new Response("Invalid request origin", { status: 403 });
  const mode = perf360CheckoutMode();
  const appUrl = process.env.NEXT_PUBLIC_APP_URL;
  if (!mode || !appUrl) return NextResponse.json({ error: "CHECKOUT_NOT_ENABLED" }, { status: 503 });
  const body = await req.json().catch(() => null) as { organizationId?: string; packageKey?: string } | null;
  const pkg = perf360Packages().find(p => p.key === body?.packageKey);
  if (!body || !UUID.test(body.organizationId ?? "") || !pkg) return NextResponse.json({ error: "BAD_INPUT" }, { status: 400 });
  if (!pkg.priceId) return NextResponse.json({ error: "PACKAGE_NOT_CONFIGURED" }, { status: 409 });

  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "UNAUTHENTICATED" }, { status: 401 });
  const rate = await consumeRateLimit(`perf360-checkout:${user.id}`, 5, 600);
  if (!rate.allowed) return NextResponse.json({ error: "RATE_LIMITED" }, { status: 429 });
  const { data: m } = await supabase.from("organization_memberships").select("role").eq("organization_id", body.organizationId!)
    .eq("user_id", user.id).eq("active", true).maybeSingle();
  if (!m || !["owner", "admin"].includes(m.role)) return NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });

  const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!);
  const price = await stripe.prices.retrieve(pkg.priceId);
  if (!price.active || price.type !== "one_time" || !price.unit_amount) return NextResponse.json({ error: "PACKAGE_NOT_CONFIGURED" }, { status: 409 });

  const admin = createAdminSupabase();
  // Una sola orden pendiente por paquete: evita doble cobro por clics repetidos.
  const { data: pending } = await admin.from("perf_360_credit_orders").select("id,stripe_session_id")
    .eq("organization_id", body.organizationId!).eq("package_key", pkg.key).eq("status", "pending").maybeSingle();
  if (pending?.stripe_session_id) {
    const existing = await stripe.checkout.sessions.retrieve(pending.stripe_session_id);
    if (existing.status === "open" && existing.url) return NextResponse.json({ url: existing.url });
    await admin.from("perf_360_credit_orders").update({ status: existing.status === "complete" ? "paid" : "expired", updated_at: new Date().toISOString() }).eq("id", pending.id);
    if (existing.status === "complete") return NextResponse.json({ error: "ORDER_ALREADY_PAID" }, { status: 409 });
  } else if (pending) {
    await admin.from("perf_360_credit_orders").update({ status: "cancelled", updated_at: new Date().toISOString() }).eq("id", pending.id);
  }
  const { data: order, error } = await admin.from("perf_360_credit_orders").insert({
    organization_id: body.organizationId, package_key: pkg.key, amount_cents: price.unit_amount,
    currency: (price.currency ?? "mxn").toUpperCase(), requested_by: user.id,
  }).select("id").single();
  if (error || !order) return NextResponse.json({ error: "ORDER_FAILED" }, { status: 409 });
  const session = await stripe.checkout.sessions.create({
    mode: "payment", line_items: [{ price: price.id, quantity: 1 }],
    client_reference_id: body.organizationId,
    metadata: { perf360_order: order.id, organization_id: body.organizationId!, package_key: pkg.key, capacity: String(pkg.capacity) },
    payment_intent_data: { metadata: { perf360_order: order.id } },
    success_url: `${appUrl}/desempeno/360?empresa=${body.organizationId}&compra=ok`,
    cancel_url: `${appUrl}/desempeno/360?empresa=${body.organizationId}&compra=cancelada`,
  }, { idempotencyKey: `perf360-order-${order.id}` });
  await admin.from("perf_360_credit_orders").update({ stripe_session_id: session.id, updated_at: new Date().toISOString() }).eq("id", order.id);
  await admin.from("perf_audit_log").insert({ organization_id: body.organizationId, actor_id: user.id, action: "credits.checkout", target_id: order.id, detail: { package: pkg.key, mode } });
  return NextResponse.json({ url: session.url });
}
