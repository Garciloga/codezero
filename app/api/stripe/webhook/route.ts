import {expireSignedV21Checkout} from '../../../../lib/commercial/pricing-360-v21-live-expiration.mjs';
import {processSignedV21Risk} from '../../../../lib/commercial/pricing-360-v21-live-risk.mjs';
import {ownsV21Metadata,processSignedV21Initial} from '../../../../lib/commercial/pricing-360-v21-live-initial.mjs';
import {ownsTalentEvent} from '../../../../lib/talent/finance/live-routing';
import {talentWebhook} from '../../../../lib/talent/finance/webhook-handler';
import {commercialEnabled,syncCommercialEvent} from '../../../../lib/commercial-billing-server';
import {enterpriseModularLiveWebhooksEnabled} from '../../../../lib/enterprise-modular-live-stripe-preflight';
import {handleEnterpriseLiveStripeEvent} from '../../../../lib/enterprise-live-webhook-server';
import {claimStripeEvent,finishStripeEvent} from '../../../../lib/stripe-event-lease';
import {assertPaidCheckoutActivation,verifiedCheckoutPlan} from '../../../../lib/stripe-checkout-verification';
import {observeOperation} from "../../../../lib/operation-observability";
import Stripe from "stripe";
import {syncSeatSubscription} from '../../../../lib/seat-billing';
import {assertPaidSeatCheckoutActivation} from '../../../../lib/seat-checkout-activation.mjs';
import {cancellationAction} from '../../../../lib/cancellation-history';
import { classifySubscription } from "../../../../lib/subscription-classification";
import { headers } from "next/headers";
import { createAdminSupabase } from "../../../../lib/admin";
import { basePriceToPlan } from "../../../../lib/billing-interval";
import {recordSeatInvoicePayment} from '../../../../lib/business-intelligence/finance-ledger.mjs';
import {syncOpportunitySubscription} from '../../../../lib/opportunity-billing';

// Monthly and, when configured, annual prices resolve to the same plan.
const priceToPlan: Record<string, "starter" | "pro" | "enterprise" | undefined> = basePriceToPlan(process.env);

const aiTutorPrices = new Set([
  process.env.STRIPE_AI_TUTOR_MONTH1_PRICE_ID,
  process.env.STRIPE_AI_TUTOR_MONTH2_PRICE_ID,
  process.env.STRIPE_AI_TUTOR_MONTH3PLUS_PRICE_ID,
].filter(Boolean) as string[]);

function isAiTutorSubscription(subscription: Stripe.Subscription) {
 return classifySubscription(subscription.items.data,priceToPlan,aiTutorPrices).legacyTutor;
}
function getPlanFromSubscription(subscription: Stripe.Subscription) {
 return classifySubscription(subscription.items.data,priceToPlan,aiTutorPrices).basePlan;
}

function customerIdOf(value: Stripe.Subscription["customer"] | Stripe.Invoice["customer"] | Stripe.Checkout.Session["customer"]) {
  return typeof value === "string" ? value : value?.id ?? null;
}

async function handlePOST(req: Request) {
  const stripeSecretKey = process.env.STRIPE_SECRET_KEY;
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

  if (!stripeSecretKey || !webhookSecret) {
    return new Response("Stripe not configured", { status: 503 });
  }

  const stripe = new Stripe(stripeSecretKey);
  const signature = (await headers()).get("stripe-signature");

  if (!signature) return new Response("Missing signature", { status: 400 });
  const body = await req.text();

  let event: Stripe.Event;

  try {
    event = stripe.webhooks.constructEvent(body, signature, webhookSecret);
  } catch {
    return new Response("Invalid signature", { status: 400 });
  }

  const admin = createAdminSupabase();
  try {
    const handledRisk = await processSignedV21Risk({
      event, env: process.env, stripe,
      findReceipt: async chargeId => {
        const {data,error} = await admin.rpc('pricing_v21_live_risk_receipt',{p_charge_id:chargeId});
        if (error) throw Error('V21_RISK_RECEIPT_UNAVAILABLE');
        return data;
      },
      commit: async riskEvent => {
        const {data,error} = await admin.rpc('pricing_v21_live_record_risk',{p_event:riskEvent});
        if (error) throw Error('V21_RISK_COMMIT_FAILED');
        return data;
      },
    });
    if (handledRisk) return Response.json({received:true,flow:'pricing-v21-live-risk'});
  } catch {
    return new Response('Pricing v2.1 risk reconciliation unavailable',{status:503,headers:{'Retry-After':'30'}});
  }
  // v2.1 events never fall through to legacy billing, even while disabled.
  if(ownsV21Metadata(event)){
    try{
      if (event.type === 'checkout.session.expired') {
        await expireSignedV21Checkout({
          event,env:process.env,stripe,
          expire:async reference => {
            const {data,error}=await admin.rpc('pricing_v21_live_checkout_expire',{
              p_order:reference.orderId,p_org:reference.organizationId,p_session:reference.sessionId,
              p_customer:reference.customerId,p_plan:reference.plan,p_deadline:reference.expiresAt,
            });
            if (error) throw Error('V21_EXPIRATION_UNAVAILABLE');
            return data;
          },
        });
        return Response.json({received:true,flow:'pricing-v21-live-expiration'});
      }
      await processSignedV21Initial({event,env:process.env,stripe,
        loadOrder:async(order,org)=>{const {data,error}=await admin.rpc('pricing_v21_live_payment_order',{p_order:order,p_org:org});if(error)throw Error('V21_ORDER_UNAVAILABLE');return data},
        accept:async receipt=>{const {data,error}=await admin.rpc('pricing_v21_live_accept_initial',{p_receipt:receipt});if(error)throw Error('V21_COMMIT_FAILED');return data}
      });
      return Response.json({received:true,flow:'pricing-v21-live'});
    }catch{return new Response('Pricing v2.1 reconciliation unavailable',{status:503,headers:{'Retry-After':'30'}});}
  }
  // Talent uses the existing signed endpoint, isolated mappings and a separate durable lease namespace.
  if(process.env.TALENT_LIVE_SCHEMA_APPROVED==='1.0.0'){
    try{
      if(await ownsTalentEvent(stripe,admin,event))return talentWebhook(new Request(req.url,{method:'POST',headers:req.headers,body}),{stripe:()=>stripe,db:()=>admin,secret:()=>webhookSecret,livemode:true});
    }catch{return new Response('Talent routing unavailable',{status:503,headers:{'Retry-After':'30'}});}
  }
  // Enterprise Live: isolate signed events from legacy, grant NOTHING before paid reconciliation.
  // Gate remains OFF until real module delivery is verified.
  if(enterpriseModularLiveWebhooksEnabled()){
    try{
      if(await handleEnterpriseLiveStripeEvent(stripe,admin,event))
        return Response.json({received:true,flow:'enterprise-live-v1'});
    }catch{
      return new Response('Enterprise live reconciliation unavailable',
        {status:503,headers:{'Retry-After':'30'}});
    }
  }
  // Contratación modular v1: solo suscripciones con metadata garciloga_billing=commercial-v1.
  // Idempotencia propia (commercial_stripe_events); nunca toca plan base, seats, Talent ni Oportunidades.
  if(commercialEnabled()){
    try{if(await syncCommercialEvent(stripe,admin,event))return Response.json({received:true,flow:'commercial-v1'});}
    catch{return new Response('Commercial sync unavailable',{status:503,headers:{'Retry-After':'30'}});}
  }
  const now = new Date();
  const nowIso = now.toISOString();

  let lease:Awaited<ReturnType<typeof claimStripeEvent>>;
  try{lease=await claimStripeEvent(admin,event);}catch{return new Response('Webhook claim failed',{status:500});}
  if(lease.state==='processed')return Response.json({received:true,duplicate:true});
  if(lease.state==='busy')return new Response('Webhook busy',{status:503,headers:{'Retry-After':'30'}});

  try {
    // Dedicated add-on events must never overwrite or cancel the customer's base plan.
    let opportunitySub:Stripe.Subscription|null=null;
    if(event.type==='checkout.session.completed'||event.type==='checkout.session.async_payment_succeeded'){
      const checkout=event.data.object as Stripe.Checkout.Session;
      if(checkout.metadata?.addon_key==='opportunities'){
        const id=typeof checkout.subscription==='string'?checkout.subscription:checkout.subscription?.id;
        if(!id)throw Error('OPPORTUNITY_SUBSCRIPTION_REQUIRED');
        opportunitySub=await stripe.subscriptions.retrieve(id);
      }
    }else if(['customer.subscription.created','customer.subscription.updated','customer.subscription.deleted'].includes(event.type)){
      const notified=event.data.object as Stripe.Subscription;
      if(notified.metadata?.addon_key==='opportunities')opportunitySub=event.type==='customer.subscription.deleted'?notified:await stripe.subscriptions.retrieve(notified.id);
    }else if(event.type==='invoice.paid'||event.type==='invoice.payment_failed'){
      const invoice=event.data.object as Stripe.Invoice;
      const ref=invoice.parent?.subscription_details?.subscription??(invoice as unknown as {subscription?:string|Stripe.Subscription}).subscription;
      const id=typeof ref==='string'?ref:ref?.id;
      if(id){const subscription=await stripe.subscriptions.retrieve(id);if(subscription.metadata?.addon_key==='opportunities')opportunitySub=subscription;}
    }
    if(opportunitySub){
      if(!await syncOpportunitySubscription(stripe,admin,opportunitySub,event.type==='customer.subscription.deleted'))throw Error('INVALID_OPPORTUNITY_SUBSCRIPTION');
      await finishStripeEvent(admin,event.id,lease.token,true);
      return Response.json({received:true});
    }
    if (event.type === "checkout.session.completed" || event.type === "checkout.session.async_payment_succeeded") {
      const session = event.data.object as Stripe.Checkout.Session;
      const userId = session.metadata?.user_id;
      const addonKey = session.metadata?.addon_key;
      const plan = session.metadata?.plan_name;
      const validPlan = plan === "starter" || plan === "pro" || plan === "enterprise";

      if (session.metadata?.garciloga_seat_order && session.payment_status === 'paid') {
        const subscriptionId = typeof session.subscription === 'string' ? session.subscription : session.subscription?.id;
        if (!subscriptionId) throw Error('SEAT_SUBSCRIPTION_MISSING');
        const subscription=await stripe.subscriptions.retrieve(subscriptionId);
        const seatSynced=await syncSeatSubscription(stripe,subscription);
        if(!seatSynced)throw Error('SEAT_CHECKOUT_ORDER_NOT_FOUND');
        // A successful RPC invocation is not proof of an activated organization.
        // Read back both the order and its contract for EVERY paid seat Checkout,
        // including purchases that did not use a discount.
        const orderId=session.metadata.garciloga_seat_order;
        const {data:paidOrder,error:paidOrderError}=await admin.from('company_seat_orders')
          .select('id,requester_id,organization_id,stripe_subscription_id,stripe_customer_id,status')
          .eq('id',orderId).maybeSingle();
        if(paidOrderError||!paidOrder?.organization_id)
          throw Error('SEAT_CHECKOUT_ORDER_NOT_ACTIVATED');
        const {data:paidContract,error:paidContractError}=await admin.from('organization_contracts')
          .select('organization_id,reference,active')
          .eq('organization_id',paidOrder.organization_id).maybeSingle();
        if(paidContractError)throw Error('SEAT_CHECKOUT_CONTRACT_READ_FAILED');
        assertPaidSeatCheckoutActivation(session,subscription,paidOrder,paidContract);
        // Only the signed, paid seat Checkout event can consume a discount.
        // Verify actual owner, subscription and Stripe mode, never metadata alone.
        const reservationId=session.metadata?.p0_discount_reservation_id;
        if(reservationId){
          const seatOwner=session.metadata?.user_id;
          const orderId=session.metadata?.garciloga_seat_order;
          if(!seatOwner||!orderId)throw Error('SEAT_DISCOUNT_METADATA_MISSING');
          const lookup=await admin.from('company_seat_orders').select('id,requester_id,stripe_subscription_id')
            .eq('id',orderId).maybeSingle();
          const actualCustomer=typeof subscription.customer==='string'?subscription.customer:subscription.customer.id;
          const checkoutCustomer=typeof session.customer==='string'?session.customer:session.customer?.id;
          if(!seatSynced||lookup.error||!lookup.data||lookup.data.requester_id!==seatOwner||
             (lookup.data.stripe_subscription_id&&lookup.data.stripe_subscription_id!==subscriptionId)||
             session.client_reference_id!==seatOwner||subscription.metadata?.user_id!==seatOwner||
             subscription.metadata?.garciloga_seat_order!==orderId||
             subscription.livemode!==session.livemode||subscription.status!=='active'||
             !checkoutCustomer||actualCustomer!==checkoutCustomer)
             throw Error('SEAT_DISCOUNT_BINDING_INVALID');
          const {error:captureError}=await admin.rpc('p0_discount_capture_checkout',{
            p_reservation_id:reservationId,p_user:seatOwner,p_checkout_session_id:session.id
          });
          if(captureError)throw captureError;
        }
      }

      if (userId && addonKey === "ai_tutor") {
        const subscriptionId =
          typeof session.subscription === "string"
            ? session.subscription
            : session.subscription?.id ?? null;
        const customerId = customerIdOf(session.customer);
        const paymentConfirmed = session.payment_status === "paid";

        if (subscriptionId && paymentConfirmed) {
          let scheduleId: string | null = null;
          const month1 = process.env.STRIPE_AI_TUTOR_MONTH1_PRICE_ID;
          const month2 = process.env.STRIPE_AI_TUTOR_MONTH2_PRICE_ID;
          const month3 = process.env.STRIPE_AI_TUTOR_MONTH3PLUS_PRICE_ID;

          if (month1 && month3) {
            const schedule = await stripe.subscriptionSchedules.create({
              from_subscription: subscriptionId,
            },{idempotencyKey:'garciloga-tutor-schedule-'+subscriptionId});

            if (schedule.current_phase) {
              const updatedSchedule = await stripe.subscriptionSchedules.update(schedule.id, {
                end_behavior: "release",
                phases: [
                  {
                    start_date: schedule.current_phase.start_date,
                    end_date: schedule.current_phase.end_date,
                    items: [{ price: month1, quantity: 1 }],
                    metadata: { user_id: userId, addon_key: "ai_tutor", phase: "1" },
                  },
                  {
                    items: [{ price: month3, quantity: 1 }],
                    metadata: { user_id: userId, addon_key: "ai_tutor", phase: "2+" },
                  },
                ],
              });
              scheduleId = updatedSchedule.id;
            }
          }

          const { error } = await admin.from("account_addons").upsert({
            user_id: userId,
            addon_key: "ai_tutor",
            status: "active",
            stripe_customer_id: customerId,
            stripe_subscription_id: subscriptionId,
            stripe_schedule_id: scheduleId,
            current_price_id: process.env.STRIPE_AI_TUTOR_MONTH1_PRICE_ID ?? null,
            cancel_at_period_end: false,
            started_at: nowIso,
            updated_at: nowIso,
          }, { onConflict: "user_id,addon_key" });

          if (error) throw error;
        }
      } else if (userId && validPlan && !session.metadata?.garciloga_seat_order && session.payment_status === "paid") {
        const subId=typeof session.subscription==='string'?session.subscription:session.subscription?.id;if(!subId)throw Error('SUBSCRIPTION_REQUIRED');
        const verifiedPlan=verifiedCheckoutPlan(session,await stripe.subscriptions.retrieve(subId),priceToPlan);
        const { data:activated, error } = await admin
          .from("profiles")
          .update({
            plan_name: verifiedPlan,
            stripe_customer_id: customerIdOf(session.customer),
            stripe_subscription_id:
              typeof session.subscription === "string"
                ? session.subscription
                : session.subscription?.id ?? null,
            billing_status: "active",
            stripe_cancel_at_period_end: false,
            updated_at: nowIso,
          })
          .eq("id", userId).eq("status","active").is("deleted_at",null)
          .select('id,plan_name,billing_status,stripe_subscription_id').maybeSingle();

        if (error) throw error;
        // PostgREST can succeed with zero updated rows. Never acknowledge a paid
        // Checkout event or capture its discount unless entitlement persisted.
        assertPaidCheckoutActivation(activated,userId,verifiedPlan,subId);
        // Record the discount redemption only from a verified, paid Stripe session.
        const reservationId = session.metadata?.p0_discount_reservation_id;
        if (reservationId) {
          const { error: captureError } = await admin.rpc("p0_discount_capture_checkout", {
            p_reservation_id: reservationId, p_user: userId, p_checkout_session_id: session.id,
          });
          if (captureError) throw captureError;
        }
      }
    }

    if (
      event.type === "customer.subscription.created" ||
      event.type === "customer.subscription.updated" ||
      event.type === "customer.subscription.deleted"
    ) {
      const notifiedSubscription = event.data.object as Stripe.Subscription;
      const subscription = event.type === "customer.subscription.deleted" ? notifiedSubscription : await stripe.subscriptions.retrieve(notifiedSubscription.id);
      await syncSeatSubscription(stripe, subscription, event.type === 'customer.subscription.deleted');
      const customerId = customerIdOf(subscription.customer);
      const metadataUserId = subscription.metadata?.user_id;
      const aiTutor = isAiTutorSubscription(subscription);

      if (aiTutor) {
        const status =
          event.type === "customer.subscription.deleted"
            ? "canceled"
            : subscription.status === "active"
              ? "active"
              : subscription.status === "past_due"
                ? "past_due"
                : subscription.status === "unpaid"
                  ? "unpaid"
                  : "incomplete";

        const currentPriceId = subscription.items.data[0]?.price?.id ?? null;
        let addonUserId = metadataUserId ?? null;

        if (!addonUserId) {
          const { data: existingAddon, error: lookupError } = await admin
            .from("account_addons")
            .select("user_id")
            .eq("addon_key", "ai_tutor")
            .eq("stripe_subscription_id", subscription.id)
            .eq("stripe_customer_id", customerId)
            .maybeSingle();
          if (lookupError) throw lookupError;
          addonUserId = existingAddon?.user_id ?? null;
        }

        if (addonUserId && customerId) {
          // Initial binding requires the verified, paid Checkout branch above.
          // An old lifecycle webhook must never re-create or overwrite a newer
          // AI Tutor subscription; customer ID and current subscription must
          // BOTH match before any status/price changes are accepted.
          const { error } = await admin.from("account_addons").update({
            status,
            current_price_id: currentPriceId,
            cancel_at_period_end:
              event.type === "customer.subscription.deleted"
                ? false
                : Boolean(subscription.cancel_at_period_end),
            updated_at: nowIso,
          })
          .eq("user_id", addonUserId)
          .eq("addon_key", "ai_tutor")
          .eq("stripe_customer_id", customerId)
          .eq("stripe_subscription_id", subscription.id);

          if (error) throw error;
        }
      } else if (getPlanFromSubscription(subscription)) {
        const plan = getPlanFromSubscription(subscription);
        const cancellation=cancellationAction(event.type,Boolean(subscription.cancel_at_period_end),event.data.previous_attributes);
        if(cancellation){
          let target=admin.from('profiles').select('id').eq('stripe_subscription_id',subscription.id);
          if(metadataUserId)target=admin.from('profiles').select('id').eq('id',metadataUserId).eq('stripe_subscription_id',subscription.id);
          const {data:cancelOwner,error:cancelOwnerError}=await target.maybeSingle();
          if(cancelOwnerError)throw cancelOwnerError;
          if(cancelOwner){const {error}=await admin.from('account_cancellation_history').upsert({event_id:event.id,user_id:cancelOwner.id,subscription_id:subscription.id,action:cancellation,occurred_at:new Date(event.created*1000).toISOString()},{onConflict:'event_id',ignoreDuplicates:true});if(error)throw error;}
        }
        const combinedTutor = subscription.items.data.some(item=>aiTutorPrices.has(item.price.id));
        const usable = ["active", "trialing", "past_due"].includes(subscription.status) || (combinedTutor && subscription.status === "unpaid");

        let query = admin.from("profiles").update({
          plan_name:
            event.type === "customer.subscription.deleted"
              ? "free"
              : usable && plan
                ? plan
                : "free",
          billing_status:
            event.type === "customer.subscription.deleted"
              ? "canceled"
              : subscription.status,
          stripe_cancel_at_period_end:
            event.type === "customer.subscription.deleted"
              ? false
              : Boolean(subscription.cancel_at_period_end),
          stripe_customer_id: customerId,
          stripe_subscription_id: usable ? subscription.id : null,
          updated_at: nowIso,
        });

        if (metadataUserId) {
          query = query.eq("id", metadataUserId);
        } else if (customerId) {
          query = query.eq("stripe_customer_id", customerId);
        } else {
          query = query.eq("id", "__no_matching_profile__");
        }

        // A delayed update/deletion for an older subscription must never
        // downgrade a newer active subscription or change another account.
        // Checkout's verified paid event binds the subscription to the profile
        // first; later lifecycle events may only update that same binding.
        query = query.eq("stripe_subscription_id", subscription.id)
          .eq("status","active").is("deleted_at",null);

        const { error } = await query;
        if (error) throw error;
        const {data:owner,error:ownerError}=await admin.from("profiles").select("id").eq("stripe_subscription_id",subscription.id).maybeSingle();
        if(ownerError)throw ownerError;
        const addonOwner=owner?.id??metadataUserId;
        if(addonOwner){
          const tutorItem=subscription.items.data.find(item=>aiTutorPrices.has(item.price.id));
          const {data:previous,error:previousError}=await admin.from("account_addons").select("status,cancel_at_period_end").eq("user_id",addonOwner).eq("addon_key","ai_tutor").eq("stripe_subscription_id",subscription.id).maybeSingle();
          if(previousError)throw previousError;
          if(tutorItem&&event.type!=="customer.subscription.deleted"){
            const status=subscription.status==='active'?(previous?.status==='active'?'active':'incomplete'):['past_due','unpaid'].includes(subscription.status)?'past_due':'incomplete';
            const saved=await admin.from('account_addons').upsert({user_id:addonOwner,addon_key:'ai_tutor',catalog_key:'ai_tutor',status,stripe_customer_id:customerId,stripe_subscription_id:subscription.id,stripe_subscription_item_id:tutorItem.id,current_price_id:tutorItem.price.id,cancel_at_period_end:previous?.cancel_at_period_end??false,updated_at:nowIso},{onConflict:'user_id,addon_key'});if(saved.error)throw saved.error;
          }else if(previous){const saved=await admin.from('account_addons').update({status:'canceled',stripe_subscription_item_id:null,cancel_at_period_end:false,updated_at:nowIso}).eq('user_id',addonOwner).eq('addon_key','ai_tutor').eq('stripe_subscription_id',subscription.id);if(saved.error)throw saved.error;}
        }
      }
    }

    if (event.type === "invoice.paid" || event.type === "invoice.payment_failed") {
      const notifiedInvoice = event.data.object as Stripe.Invoice;
      const invoice = await stripe.invoices.retrieve(notifiedInvoice.id!);
      const customerId = customerIdOf(invoice.customer);
      const invoiceLines = invoice.lines?.data ?? [];
      const aiTutorInvoice = invoiceLines.some((line) => {
        const priceId =
          line?.pricing?.price_details?.price ??
          (line as unknown as {price?:{id?:string}})?.price?.id ??
          null;
        return priceId ? aiTutorPrices.has(typeof priceId === "string" ? priceId : priceId.id) : false;
      });

      const subscriptionRef=invoice.parent?.subscription_details?.subscription ?? (invoice as unknown as {subscription?:string}).subscription;
      const invoiceSubscriptionId=typeof subscriptionRef==='string'?subscriptionRef:subscriptionRef?.id;
      if(customerId&&invoiceSubscriptionId){
        const current=await stripe.subscriptions.retrieve(invoiceSubscriptionId);
        await syncSeatSubscription(stripe,current);
        if(event.type==='invoice.paid')await recordSeatInvoicePayment(admin,invoice,invoiceSubscriptionId,customerId);
        if(event.type==='invoice.paid'&&invoice.status==='paid'){
          // Stripe's signed paid invoice is the authority for a one-time credit.
          // The reservation UUID must appear on the negative invoice line;
          // an arbitrary metadata field on the subscription is not enough.
          const lines=await stripe.invoices.listLineItems(invoice.id,{limit:100});
          if(lines.has_more)throw Error('DISCOUNT_INVOICE_REQUIRES_REVIEW');
          const credits=lines.data.filter(line=>Boolean(line.metadata?.p0_adjustment_reservation_id));
          if(credits.length>1)throw Error('DUPLICATE_DISCOUNT_ADJUSTMENT_LINES');
          for(const line of credits){
            const reservationId=line.metadata?.p0_adjustment_reservation_id;
            const amount=Number(line.metadata?.p0_adjustment_credit_cents);
            const purpose=line.metadata?.p0_adjustment_purpose;
            if(!reservationId||!['add_seats','plan_upgrade'].includes(purpose??'')||
              !Number.isSafeInteger(amount)||amount<1||line.amount!==-amount||
              line.currency!=='mxn'||!invoice.livemode||current.customer!==undefined&&customerIdOf(current.customer)!==customerId)
              throw Error('INVALID_PAID_ADJUSTMENT_LINE');
            const {data:reservation,error:readError}=await admin.from('p0_discount_adjustments')
              .select('id,actor_id,stripe_subscription_id,credit_cents,purpose')
              .eq('id',reservationId).maybeSingle();
            if(readError||!reservation||reservation.stripe_subscription_id!==invoiceSubscriptionId||
              reservation.credit_cents!==amount||reservation.purpose!==purpose)
              throw Error('INVALID_ADJUSTMENT_RESERVATION');
            const {data:owner,error:ownerError}=await admin.from('profiles')
              .select('id').eq('id',reservation.actor_id).eq('stripe_customer_id',customerId)
              .eq('stripe_subscription_id',invoiceSubscriptionId).eq('status','active').maybeSingle();
            if(ownerError||!owner)throw Error('ADJUSTMENT_OWNER_MISMATCH');
            const {error:captureError}=await admin.rpc('p0_discount_adjustment_capture',{
              p_reservation_id:reservationId,p_actor:reservation.actor_id,
              p_invoice_id:invoice.id,p_subscription_id:invoiceSubscriptionId,p_credit:amount
            });
            if(captureError)throw Error('ADJUSTMENT_CAPTURE_FAILED');
          }
        }

        const latest=typeof current.latest_invoice==='string'?current.latest_invoice:current.latest_invoice?.id;
        if(latest===invoice.id && (event.type!=='invoice.paid'||invoice.status==='paid')){
        if(aiTutorInvoice && current.items.data.some(item=>aiTutorPrices.has(item.price.id))){
          const saved=await admin.from('account_addons').update({status:event.type==='invoice.paid'?'active':'past_due',updated_at:nowIso}).eq('stripe_subscription_id',invoiceSubscriptionId).eq('stripe_customer_id',customerId).eq('addon_key','ai_tutor');if(saved.error)throw saved.error;
        }
        const saved=await admin.from('profiles').update({billing_status:event.type==='invoice.paid'?'active':'past_due',updated_at:nowIso}).eq('stripe_subscription_id',invoiceSubscriptionId).eq('stripe_customer_id',customerId);if(saved.error)throw saved.error;
        }
      }
    }

    await finishStripeEvent(admin,event.id,lease.token,true);

    return Response.json({ received: true });
  } catch (error) {
    try{await finishStripeEvent(admin,event.id,lease.token,false);}catch{}

    return new Response("Webhook processing failed", { status: 500 });
  }
}


export const POST=observeOperation("webhook",handlePOST,false);
