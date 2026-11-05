import {supportSession} from '../../../../lib/support-session';
import {PUBLIC_TERMS_VERSION} from '../../../../lib/legal-document-version';
import {boundedJson} from '../../../../lib/bounded-json';
import Stripe from "stripe";
import { randomInt } from "node:crypto";
import { createServerSupabase } from "../../../../lib/supabase-server";
import { NextResponse } from "next/server";
import { isTrustedBrowserRequest } from "../../../../lib/security";
import { consumeRateLimit } from "../../../../lib/rate-limit";
import { basePriceId, parseBillingInterval, type PaidPlan } from "../../../../lib/billing-interval";
import { parseBillingCurrency, monthlyAmount, monthlyPriceId, usdBillingConfigured } from '../../../../lib/billing-currency';
import { createAdminSupabase } from '../../../../lib/admin';
import { workspaceSandboxEnabled, workspaceProductionEnabled, isUuid } from '../../../../lib/workspace-sandbox';
import { eligibleDiscount } from '../../../../lib/p0/discount-eligibility-server';
import { assertCheckoutCoupon } from '../../../../lib/p0/checkout-coupon-guard.mjs';

// Separate checkout kill switches for Stripe Test and owner-authorized Stripe Live.
const discountCheckoutEnabled = (key: string, currency: string) =>
  (workspaceSandboxEnabled() && process.env.GARCILOGA_P0_DISCOUNT_CHECKOUT === '1' && key.startsWith('sk_test_')) ||
  (currency === 'mxn' && workspaceProductionEnabled() &&
   process.env.GARCILOGA_P0_DISCOUNT_OWNER === '1' &&
   process.env.GARCILOGA_P0_DISCOUNT_LIVE_CHECKOUT === '1' && key.startsWith('sk_live_'));

const annualDiscountEnabled=(key:string,currency:string)=>currency==='mxn'&&
  workspaceProductionEnabled()&&process.env.GARCILOGA_P0_DISCOUNT_OWNER==='1'&&
  process.env.GARCILOGA_P0_DISCOUNT_ANNUAL==='1'&&key.startsWith('sk_live_');

export async function POST(req: Request) {
  if (!isTrustedBrowserRequest(req)) {
    return new Response("Invalid request origin", { status: 403 });
  }
  const stripeSecretKey = process.env.STRIPE_SECRET_KEY;
  const appUrl = process.env.NEXT_PUBLIC_APP_URL;

  if (!stripeSecretKey) {
    return NextResponse.json({ error: "STRIPE_NOT_CONFIGURED" }, { status: 503 });
  }

  if (!appUrl) {
    return NextResponse.json({ error: "APP_URL_NOT_CONFIGURED" }, { status: 503 });
  }

  if(await supportSession())return NextResponse.json({error:'FORBIDDEN'},{status:403});
  const stripe = new Stripe(stripeSecretKey);
  const supabase = await createServerSupabase();

  const {
    data: { user },
    error:authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json({ error: "UNAUTHENTICATED" }, { status: 401 });
  }

  const rate = await consumeRateLimit(`checkout:${user.id}`, 5, 600);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "RATE_LIMITED" },
      { status: 429, headers: { "Retry-After": String(rate.retry_after_seconds) } }
    );
  }

  let payload: { plan?: string; paymentAuthorization?: boolean; termsAccepted?: boolean; interval?: unknown; currency?: unknown; checkoutRequestId?: unknown };

  try {
    const parsed=await boundedJson(req,8192);
    if(!parsed||typeof parsed!=='object'||Array.isArray(parsed))throw Error('INVALID_REQUEST');
    payload=parsed as typeof payload;
  } catch {
    return NextResponse.json({ error: "INVALID_REQUEST" }, { status: 400 });
  }

  const { plan, paymentAuthorization } = payload;

  if (paymentAuthorization !== true) {
    return NextResponse.json({ error: "PAYMENT_AUTHORIZATION_REQUIRED" }, { status: 400 });
  }
  if (payload.termsAccepted !== true) {
    return NextResponse.json({ error: "TERMS_ACCEPTANCE_REQUIRED" }, { status: 400 });
  }

  if (plan === "enterprise") return NextResponse.json({error:"CONTACT_REQUIRED"},{status:409});
  if (typeof plan !== "string" || !["starter", "pro"].includes(plan)) {
    return NextResponse.json({ error: "INVALID_PLAN" }, { status: 400 });
  }

  const interval = parseBillingInterval(payload.interval);
  if (!interval) {
    return NextResponse.json({ error: "INVALID_INTERVAL" }, { status: 400 });
  }

  const currency = parseBillingCurrency(payload.currency);
  if (!currency) return NextResponse.json({error:'INVALID_CURRENCY'},{status:400});
  if (currency === 'usd' && (interval !== 'month' || !usdBillingConfigured())) return NextResponse.json({error:'CURRENCY_NOT_AVAILABLE'},{status:409});
  const price = currency === 'usd' ? monthlyPriceId(plan as PaidPlan, currency) : basePriceId(plan as PaidPlan, interval, process.env);

  if (!price) {
    return NextResponse.json({ error: "PRICE_NOT_CONFIGURED" }, { status: 400 });
  }

  const { data: profile, error:profileError } = await supabase
    .from("profiles")
    .select("status, deleted_at, plan_name, stripe_customer_id, stripe_subscription_id")
    .eq("id", user.id)
    .single();

  if (profileError || !profile || profile.status !== "active" || profile.deleted_at) {
    return NextResponse.json({ error: "ACCOUNT_INACTIVE" }, { status: 403 });
  }

  if (
    profile.stripe_customer_id &&
    profile.stripe_subscription_id &&
    profile.plan_name &&
    profile.plan_name !== "free"
  ) {
    const portal = await stripe.billingPortal.sessions.create({
      customer: profile.stripe_customer_id,
      return_url: `${appUrl}/profile`,
    });

    return NextResponse.json({ url: portal.url, existingSubscription: true });
  }

  const approvedPrice=await stripe.prices.retrieve(price);
  const expected=monthlyAmount(plan as PaidPlan,currency);
  if(!approvedPrice.active||approvedPrice.currency!==currency||approvedPrice.billing_scheme!=='per_unit'||approvedPrice.transform_quantity||!approvedPrice.recurring||approvedPrice.recurring.usage_type!=='licensed'||approvedPrice.recurring.interval!==interval||approvedPrice.recurring.interval_count!==1||(interval==='month'&&approvedPrice.unit_amount!==expected))return NextResponse.json({error:'PRICE_CONFIGURATION_MISMATCH'},{status:409});
  // The browser never sends a price, percentage or coupon: the grant is selected and
  // reserved on the server, and only a once-only coupon matching it reaches Stripe.
  let discount: { grantId: string; couponId: string; reservationId: string; requestId: string } | null = null;
  if ((interval==='month'&&discountCheckoutEnabled(stripeSecretKey,currency))||
      (interval==='year'&&annualDiscountEnabled(stripeSecretKey,currency))) {
    const eligibility = await eligibleDiscount(createAdminSupabase(), supabase, user.id, plan as PaidPlan,'first_purchase',interval);
    if (!eligibility.ok) return NextResponse.json({ error: eligibility.error }, { status: eligibility.status });
    if (eligibility.discount) {
      if (!isUuid(payload.checkoutRequestId)) return NextResponse.json({ error: 'CHECKOUT_REQUEST_ID_REQUIRED' }, { status: 400 });
      const selected = eligibility.discount;
      try {
        assertCheckoutCoupon({
          discount:selected,coupon:await stripe.coupons.retrieve(selected.couponId),
          price:approvedPrice,live:stripeSecretKey.startsWith('sk_live_'),
          nowSeconds:Math.floor(Date.now()/1000),interval,
        });
      } catch {
        return NextResponse.json({ error: 'DISCOUNT_COUPON_MISMATCH' }, { status: 409 });
      }
      const { data: reservationId, error: reserveError } = await createAdminSupabase()
        .rpc(interval==='year'?'p0_discount_reserve_annual_checkout':'p0_discount_reserve_checkout', {
        p_actor: user.id, p_grant_id: selected.grantId, p_checkout_request_id: payload.checkoutRequestId, p_plan: plan,
      });
      if (reserveError || typeof reservationId !== 'string') return NextResponse.json({ error: 'DISCOUNT_NOT_AVAILABLE' }, { status: 409 });
      discount = { grantId: selected.grantId, couponId: selected.couponId, reservationId, requestId: payload.checkoutRequestId as string };
    }
  }
  const discountMetadata: Record<string, string> = discount
    ? { p0_discount_grant_id: discount.grantId, p0_discount_reservation_id: discount.reservationId, p0_discount_billing_interval:interval }
    : {};

  let session: Stripe.Checkout.Session;
  try {
  session = await stripe.checkout.sessions.create({
    integration_identifier: "codezero-base-" + Array.from({length:8},()=>String.fromCharCode(97+randomInt(26))).join(""),
    mode: "subscription",
    currency,
    line_items: [{ price, quantity: 1 }],
    ...(profile.stripe_customer_id
      ? { customer: profile.stripe_customer_id }
      : { customer_email: user.email }),
    client_reference_id: user.id,
    metadata: {
      user_id: user.id,
      plan_name: plan,
      billing_interval: interval,
      billing_currency: currency,
      terms_version: PUBLIC_TERMS_VERSION,
      payment_authorization_confirmed: "true",
      payment_authorization_confirmed_at: new Date().toISOString(),
      terms_acceptance_confirmed: "true",
      terms_acceptance_confirmed_at: new Date().toISOString(),
      ...discountMetadata,
    },
    ...(discount ? { discounts: [{ coupon: discount.couponId }], expires_at: Math.floor(Date.now() / 1000) + 30 * 60 } : {}),
    subscription_data: {
      metadata: {
        user_id: user.id,
        plan_name: plan,
        billing_interval: interval,
        billing_currency: currency,
        terms_version: PUBLIC_TERMS_VERSION,
        payment_authorization_confirmed: "true",
        terms_acceptance_confirmed: "true",
      },
    },
    success_url: `${appUrl}/dashboard?checkout=success`,
    cancel_url: `${appUrl}/pricing?checkout=cancelled`,
  }, discount ? { idempotencyKey: 'p0-discount-checkout:' + discount.requestId } : undefined);
  } catch (error) {
    if (discount) await createAdminSupabase().rpc('p0_discount_release_checkout', { p_actor: user.id, p_checkout_request_id: discount.requestId });
    throw error;
  }

  return NextResponse.json({ url: session.url });
}

