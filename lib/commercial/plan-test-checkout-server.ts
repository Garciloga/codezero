import "server-only";
import Stripe from "stripe";
import { assertStripeTestOnly } from "../enterprise-stripe-test-proposal";
import { requireEnterpriseNoLegacyDoubleCharge } from "../enterprise-modular-legacy-audit-server";
import { createServerSupabase } from "../supabase-server";
import { createAdminSupabase } from "../admin";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const PLAN_TEST_PRICE_VERSION = "v1";
export const PURCHASABLE_PLANS = ["core", "workforce", "growth", "complete"] as const;
export type PurchasablePlan = (typeof PURCHASABLE_PLANS)[number];

/** Stripe TEST only, opt-in. Live keys are rejected before any network call. */
export function planTestCheckoutEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return env.GARCILOGA_PLAN_STRIPE_TEST_CHECKOUT === "1" && typeof env.STRIPE_TEST_SECRET_KEY === "string" && env.STRIPE_TEST_SECRET_KEY.startsWith("sk_test_");
}
export const planPriceLookupKey = (plan: string) => `garciloga_plan_${plan}_seat_year_${PLAN_TEST_PRICE_VERSION}`;

/** Finds the per-seat annual TEST price for a plan, creating it once if missing; any mismatch fails closed. */
export async function ensurePlanTestPrice(stripe: Stripe, plan: PurchasablePlan, unitAmountCents: number): Promise<string> {
  const lookup = planPriceLookupKey(plan);
  const found = await stripe.prices.list({ lookup_keys: [lookup], active: true, limit: 2 });
  if (found.data.length > 1) throw Error("PLAN_TEST_PRICE_NOT_UNIQUE");
  const price = found.data[0];
  if (price) {
    if (price.livemode || price.currency !== "mxn" || price.unit_amount !== unitAmountCents || price.recurring?.interval !== "year")
      throw Error("PLAN_TEST_PRICE_MISMATCH");
    return price.id;
  }
  const created = await stripe.prices.create({
    currency: "mxn", unit_amount: unitAmountCents, recurring: { interval: "year" }, lookup_key: lookup,
    product_data: { name: `Garciloga ${plan} (prueba)`, metadata: { garciloga_plan: plan } },
    metadata: { garciloga_plan: plan, catalog_version: PLAN_TEST_PRICE_VERSION },
  }, { idempotencyKey: `plan-price-${lookup}-${unitAmountCents}` });
  if (created.livemode) throw Error("PLAN_TEST_PRICE_MISMATCH");
  return created.id;
}

export async function createPlanTestCheckout(args: { organizationId: string; plan: string; seats: number; requestKey: string; origin: string }):
  Promise<{ url: string; liveCharge: false }> {
  if (!planTestCheckoutEnabled()) throw Error("PLAN_TEST_CHECKOUT_DISABLED");
  if (!UUID.test(args.organizationId) || !UUID.test(args.requestKey) || !(PURCHASABLE_PLANS as readonly string[]).includes(args.plan) ||
      !Number.isSafeInteger(args.seats) || args.seats < 5 || args.seats > 100000) throw Error("PLAN_INVALID_INPUT");
  const origin = new URL(args.origin);
  if ((origin.protocol !== "https:" && !["localhost", "127.0.0.1"].includes(origin.hostname)) || origin.username || origin.password)
    throw Error("PLAN_UNSAFE_ORIGIN");
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user?.email) throw Error("PLAN_FORBIDDEN");
  const { data: me } = await supabase.from("organization_memberships").select("role")
    .eq("organization_id", args.organizationId).eq("user_id", user.id).eq("active", true).maybeSingle();
  if (!me || !["owner", "admin"].includes(me.role)) throw Error("PLAN_FORBIDDEN");
  // Never overlap a paid legacy contract, license or seat order (no double charge). A contract created by
  // this same plan flow ('stripe-test:<sub>') is not legacy: it is upgraded in place with proration below.
  const { data: current, error: currentError } = await createAdminSupabase().from("organization_contracts")
    .select("reference,active,valid_until").eq("organization_id", args.organizationId).maybeSingle();
  if (currentError) throw Error("PLAN_ORDER_FAILED");
  const ownPlanContract = Boolean(current?.active && current.reference?.startsWith("stripe-test:sub_") && new Date(current.valid_until) > new Date());
  if (!ownPlanContract) await requireEnterpriseNoLegacyDoubleCharge(args.organizationId);
  const { data: order, error } = await supabase.rpc("commercial_plan_test_order_create", {
    p_org: args.organizationId, p_plan: args.plan, p_seats: args.seats, p_request: args.requestKey,
  });
  if (error || !order) throw Error((["PLAN_FORBIDDEN", "PLAN_MIN_SEATS", "LEGACY_CONTRACT_MIGRATION_REQUIRED", "PLAN_ALREADY_ACTIVE", "PLAN_REQUEST_KEY_REUSED", "PLAN_NOT_PURCHASABLE", "PLAN_SEAT_REDUCTION_AT_RENEWAL"]
    .find(c => error?.message?.includes(c))) ?? "PLAN_ORDER_FAILED");
  const { orderId, unitAmountCents, existingSubscription } = order as { orderId: string; unitAmountCents: number; existingSubscription?: string | null };
  const key = process.env.STRIPE_TEST_SECRET_KEY;
  assertStripeTestOnly(key);
  const stripe = new Stripe(key!);
  const price = await ensurePlanTestPrice(stripe, args.plan as PurchasablePlan, unitAmountCents);
  const metadata = { kind: "garciloga_plan", order_id: orderId, organization_id: args.organizationId, plan_key: args.plan };
  const base = origin.origin;
  if (existingSubscription) {
    // Upgrade or seat expansion: change the current TEST subscription with Stripe proration, so the
    // customer pays only the difference. The new order id travels in metadata to the webhook.
    const sub = await stripe.subscriptions.retrieve(existingSubscription);
    if (sub.livemode || sub.metadata?.kind !== "garciloga_plan" || sub.metadata?.organization_id !== args.organizationId) throw Error("PLAN_SUBSCRIPTION_MISMATCH");
    const item = sub.items.data[0];
    if (!item || sub.items.data.length !== 1) throw Error("PLAN_SUBSCRIPTION_MISMATCH");
    await stripe.subscriptions.update(sub.id, {
      items: [{ id: item.id, price, quantity: args.seats }], proration_behavior: "create_prorations", metadata,
    }, { idempotencyKey: `plan-upgrade-${args.requestKey}` });
    return { url: `${base}/planes-empresa?empresa=${args.organizationId}&pago=ok`, liveCharge: false };
  }
  const session = await stripe.checkout.sessions.create({
    mode: "subscription", customer_email: user.email, line_items: [{ price, quantity: args.seats }],
    metadata, subscription_data: { metadata }, client_reference_id: orderId,
    success_url: `${base}/planes-empresa?empresa=${args.organizationId}&pago=ok`,
    cancel_url: `${base}/planes-empresa?empresa=${args.organizationId}&pago=cancelado`,
  }, { idempotencyKey: `plan-checkout-${args.requestKey}` });
  if (session.livemode || !session.url) throw Error("PLAN_TEST_SESSION_INVALID");
  const { error: bindError } = await supabase.rpc("commercial_plan_test_order_bind", { p_order: orderId, p_session: session.id });
  if (bindError) throw Error("PLAN_ORDER_FAILED");
  return { url: session.url, liveCharge: false };
}
