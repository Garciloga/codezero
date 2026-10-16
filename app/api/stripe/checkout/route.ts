import Stripe from "stripe";

import { createServerSupabase } from "../../../../lib/supabase-server";
import { NextResponse } from "next/server";
import { isTrustedFinanceBrowserRequest } from "../../../../lib/security";
import { stripeRuntimeMode,stripeTaxReady,verifiedCheckoutPrice,approvedCheckoutAmount,hasActiveMexicoTaxRegistration } from "../../../../lib/stripe-payment-gates";
import { consumeRateLimit } from "../../../../lib/rate-limit";
import { basePriceId, parseBillingInterval, type PaidPlan } from "../../../../lib/billing-interval";

export async function POST(req: Request) {
  if (!isTrustedFinanceBrowserRequest(req)) {
    return new Response("Invalid request origin", { status: 403 });
  }
  const stripeSecretKey = process.env.STRIPE_SECRET_KEY;
  const stripeMode = stripeRuntimeMode(process.env);
  if (!stripeMode) return NextResponse.json({error:"STRIPE_MODE_UNSAFE"},{status:503});
  const appUrl = process.env.NEXT_PUBLIC_APP_URL;

  if (!stripeSecretKey) {
    return NextResponse.json({ error: "STRIPE_NOT_CONFIGURED" }, { status: 503 });
  }

  if (!appUrl) {
    return NextResponse.json({ error: "APP_URL_NOT_CONFIGURED" }, { status: 503 });
  }

  const stripe = new Stripe(stripeSecretKey);
  const supabase = await createServerSupabase();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "UNAUTHENTICATED" }, { status: 401 });
  }

  const rate = await consumeRateLimit(`checkout:${user.id}`, 5, 600);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "RATE_LIMITED" },
      { status: 429, headers: { "Retry-After": String(rate.retry_after_seconds) } }
    );
  }

  let payload: { plan?: string; paymentAuthorization?: boolean; interval?: unknown };

  try {
    payload = await req.json();
  } catch {
    return NextResponse.json({ error: "INVALID_REQUEST" }, { status: 400 });
  }

  const { plan, paymentAuthorization } = payload;

  if (paymentAuthorization !== true) {
    return NextResponse.json({ error: "PAYMENT_AUTHORIZATION_REQUIRED" }, { status: 400 });
  }

  if (plan === "enterprise") return NextResponse.json({error:"CONTACT_REQUIRED"},{status:409});
  if (typeof plan !== "string" || !["starter", "pro"].includes(plan)) {
    return NextResponse.json({ error: "INVALID_PLAN" }, { status: 400 });
  }

  const interval = parseBillingInterval(payload.interval);
  if (!interval) {
    return NextResponse.json({ error: "INVALID_INTERVAL" }, { status: 400 });
  }

  const price = basePriceId(plan as PaidPlan, interval, process.env);

  if (!price) {
    return NextResponse.json({ error: "PRICE_NOT_CONFIGURED" }, { status: 400 });
  }
  // Verify remote price before any customer or subscription write.
  let stripePriceAmount:number|null=null;
  try {
    const priceObject=await stripe.prices.retrieve(price);
    if (!verifiedCheckoutPrice(priceObject,price,interval,stripeMode))
      return NextResponse.json({error:"INVALID_CHECKOUT_PRICE"},{status:503});
    stripePriceAmount=priceObject.unit_amount;
  }catch{return NextResponse.json({error:"PRICE_LOOKUP_UNAVAILABLE"},{status:503});}

  const { data: profile } = await supabase
    .from("profiles")
    .select("status, plan_name, stripe_customer_id, stripe_subscription_id")
    .eq("id", user.id)
    .single();

  if (!profile || profile.status !== "active") {
    return NextResponse.json({ error: "ACCOUNT_INACTIVE" }, { status: 403 });
  }
  const {data:approvedPlan,error:planError}=await supabase.from("plans")
    .select("price_monthly_cents,stripe_price_id").eq("name",plan).eq("active",true).maybeSingle();
  if(planError||!approvedPlan||approvedPlan.stripe_price_id!==price||
    !approvedCheckoutAmount(stripePriceAmount,approvedPlan.price_monthly_cents,interval))
    return NextResponse.json({error:"PLAN_PRICE_MISMATCH"},{status:503});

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

  // Never block existing customers' billing portal for incomplete tax setup.
  if(!stripeTaxReady(process.env))
    return NextResponse.json({error:"TAX_NOT_CONFIGURED"},{status:503});
  try{
    const registrations=await stripe.tax.registrations.list({status:'active',limit:100});
    if(!hasActiveMexicoTaxRegistration(registrations.data,registrations.has_more,
       stripeMode,Math.floor(Date.now()/1000)))
      return NextResponse.json({error:"MX_TAX_REGISTRATION_REQUIRED"},{status:503});
  }catch{
    return NextResponse.json({error:"TAX_VERIFICATION_UNAVAILABLE"},{status:503});
  }

  // One user/plan/interval per five-minute checkout window; request bodies must
  // remain identical on retries, including the authorization timestamp.
  const checkoutBucket=Math.floor(Date.now()/300000);
  const authorizationTime=new Date(checkoutBucket*300000).toISOString();
  const session = await stripe.checkout.sessions.create({
    integration_identifier: "codezero-base",
    mode: "subscription",
    automatic_tax: {enabled:true},
    billing_address_collection: "required",
    tax_id_collection: {enabled:true},
    line_items: [{ price, quantity: 1 }],
    ...(profile.stripe_customer_id
      ? { customer: profile.stripe_customer_id }
      : { customer_email: user.email }),
    client_reference_id: user.id,
    metadata: {
      user_id: user.id,
      plan_name: plan,
      billing_interval: interval,
      terms_version: "2026-10-06",
      payment_authorization_confirmed: "true",
      payment_authorization_confirmed_at: authorizationTime,
    },
    subscription_data: {
      metadata: {
        user_id: user.id,
        plan_name: plan,
        billing_interval: interval,
        terms_version: "2026-10-06",
        payment_authorization_confirmed: "true",
      },
    },
    success_url: `${appUrl}/dashboard?checkout=success`,
    cancel_url: `${appUrl}/pricing?checkout=cancelled`,
  },{idempotencyKey:`cz-base-${user.id}-${plan}-${interval}-${checkoutBucket}`});

  return NextResponse.json({ url: session.url });
}

