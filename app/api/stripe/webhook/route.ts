import Stripe from "stripe";
import {billingEnforcementEnabled,baseSubscriptionPeriodEnd} from "../../../../lib/garciloga-billing-policy";
import {decideRenewal} from "../../../../lib/garciloga4-renewal-reconciliation";
import {syncSeatSubscription} from '../../../../lib/seat-billing';
import {cancellationAction} from '../../../../lib/cancellation-history';
import { classifySubscription } from "../../../../lib/subscription-classification";
import { headers } from "next/headers";
import { createAdminSupabase } from "../../../../lib/admin";
import { basePriceToPlan } from "../../../../lib/billing-interval";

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

const basePriceIds = Object.keys(priceToPlan);
function paidPeriodFromSubscription(subscription: Stripe.Subscription) {
  if (!getPlanFromSubscription(subscription)) return null;
  return baseSubscriptionPeriodEnd(
    subscription.items.data.map(item => ({
      price: {id: item.price.id},
      current_period_end: item.current_period_end,
    })),
    basePriceIds,
  );
}
async function verifiedPaidPeriod(stripe: Stripe, subscription: Stripe.Subscription) {
  const until=paidPeriodFromSubscription(subscription);
  if (!until) return null;
  if (subscription.status === "trialing") return until;
  if (subscription.status !== "active") return null;
  const ref=subscription.latest_invoice;
  if (!ref) return null;
  const invoice=typeof ref==="string" ? await stripe.invoices.retrieve(ref) : ref;
  return invoice.status==="paid" ? until : null;
}

function customerIdOf(value: Stripe.Subscription["customer"] | Stripe.Invoice["customer"] | Stripe.Checkout.Session["customer"]) {
  return typeof value === "string" ? value : value?.id ?? null;
}

export async function POST(req: Request) {
  const stripeSecretKey = process.env.STRIPE_SECRET_KEY;
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

  if (!stripeSecretKey || !webhookSecret) {
    return new Response("Stripe not configured", { status: 503 });
  }

  const stripe = new Stripe(stripeSecretKey);
  const body = await req.text();
  const signature = (await headers()).get("stripe-signature");

  if (!signature) return new Response("Missing signature", { status: 400 });

  let event: Stripe.Event;

  try {
    event = stripe.webhooks.constructEvent(body, signature, webhookSecret);
  } catch {
    return new Response("Invalid signature", { status: 400 });
  }

  const admin = createAdminSupabase();
  const now = new Date();
  const nowIso = now.toISOString();

  let claimAttempt: number | null = null;
  if (billingEnforcementEnabled()) {
    // This atomic RPC exists only in the ISOLATED DRAFT SQL. Fail closed
    // if the draft schema has not passed QA and been explicitly approved.
    const {data,error}=await admin.rpc('claim_billing_webhook_event',{
      p_event_id:event.id,p_event_type:event.type
    });
    if(error)return new Response('Billing webhook claim unavailable',{status:503});
    if(data?.state==='processed')return Response.json({received:true,duplicate:true});
    if(data?.state==='busy')
      return new Response('Billing event processing',{status:503,
        headers:{'Retry-After':'60'}});
    if(data?.state!=='claimed'||!Number.isSafeInteger(data.attempt)||data.attempt<1)
      return new Response('Invalid billing claim',{status:503});
    claimAttempt=data.attempt;
  } else {
    const { data: existing } = await admin
      .from("stripe_webhook_events")
      .select("event_id,status,attempts,updated_at")
      .eq("event_id", event.id)
      .maybeSingle();
  
    if (existing?.status === "processed") {
      return Response.json({ received: true, duplicate: true });
    }
  
    if (
      existing?.status === "processing" &&
      existing.updated_at &&
      now.getTime() - new Date(existing.updated_at).getTime() < 5 * 60 * 1000
    ) {
      return Response.json({ received: true, processing: true });
    }
  
    if (existing) {
      const { error } = await admin
        .from("stripe_webhook_events")
        .update({
          status: "processing",
          attempts: Number(existing.attempts ?? 0) + 1,
          last_error: null,
          updated_at: nowIso,
        })
        .eq("event_id", event.id);
  
      if (error) return new Response("Webhook claim failed", { status: 500 });
    } else {
      const { error } = await admin
        .from("stripe_webhook_events")
        .insert({
          event_id: event.id,
          event_type: event.type,
          status: "processing",
          attempts: 1,
          processed_at: null,
          updated_at: nowIso,
        });
  
      if (error) {
        if ((error as any).code === "23505") {
          return Response.json({ received: true, duplicate: true });
        }
        return new Response("Webhook claim failed", { status: 500 });
      }
    }
  
  }

  try {
    if (event.type === "checkout.session.completed" || event.type === "checkout.session.async_payment_succeeded") {
      const session = event.data.object as Stripe.Checkout.Session;
      const userId = session.metadata?.user_id;
      const addonKey = session.metadata?.addon_key;
      const plan = session.metadata?.plan_name;
      const validPlan = plan === "starter" || plan === "pro" || plan === "enterprise";

      if (session.metadata?.garciloga_seat_order && session.payment_status === 'paid') {
        const subscriptionId = typeof session.subscription === 'string' ? session.subscription : session.subscription?.id;
        if (!subscriptionId) throw Error('SEAT_SUBSCRIPTION_MISSING');
        await syncSeatSubscription(stripe, await stripe.subscriptions.retrieve(subscriptionId));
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
            });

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
      } else if (userId && validPlan && session.payment_status === "paid") {
        let paidUntil: string | null = null;
        if (billingEnforcementEnabled()) {
          const id=typeof session.subscription==="string" ? session.subscription : session.subscription?.id;
          if (!id) throw Error("BILLING_SUBSCRIPTION_MISSING");
          paidUntil=await verifiedPaidPeriod(stripe,await stripe.subscriptions.retrieve(id));
          if (!paidUntil) throw Error("BILLING_PAYMENT_NOT_VERIFIED");
        }
        const { error } = await admin
          .from("profiles")
          .update({
            plan_name: plan,
            stripe_customer_id: customerIdOf(session.customer),
            stripe_subscription_id:
              typeof session.subscription === "string"
                ? session.subscription
                : session.subscription?.id ?? null,
            billing_status: "active",
            ...(billingEnforcementEnabled() ? {paid_access_until: paidUntil} : {}),
            stripe_cancel_at_period_end: false,
            updated_at: nowIso,
          })
          .eq("id", userId);

        if (error) throw error;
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
          const { data: existingAddon } = await admin
            .from("account_addons")
            .select("user_id")
            .eq("stripe_subscription_id", subscription.id)
            .maybeSingle();
          addonUserId = existingAddon?.user_id ?? null;
        }

        if (addonUserId) {
          const { error } = await admin.from("account_addons").upsert({
            user_id: addonUserId,
            addon_key: "ai_tutor",
            status,
            stripe_customer_id: customerId,
            stripe_subscription_id: subscription.id,
            current_price_id: currentPriceId,
            cancel_at_period_end:
              event.type === "customer.subscription.deleted"
                ? false
                : Boolean(subscription.cancel_at_period_end),
            updated_at: nowIso,
          }, { onConflict: "user_id,addon_key" });

          if (error) throw error;
        }
      } else if (getPlanFromSubscription(subscription)) {
        const plan = getPlanFromSubscription(subscription);
        const cancellation=cancellationAction(event.type,Boolean(subscription.cancel_at_period_end),event.data.previous_attributes);
        if(cancellation){
          let target=admin.from('profiles').select('id').eq('stripe_subscription_id',subscription.id);
          if(metadataUserId)target=admin.from('profiles').select('id').eq('id',metadataUserId);
          const {data:cancelOwner,error:cancelOwnerError}=await target.maybeSingle();
          if(cancelOwnerError)throw cancelOwnerError;
          if(cancelOwner){const {error}=await admin.from('account_cancellation_history').upsert({event_id:event.id,user_id:cancelOwner.id,subscription_id:subscription.id,action:cancellation,occurred_at:new Date(event.created*1000).toISOString()},{onConflict:'event_id',ignoreDuplicates:true});if(error)throw error;}
        }
        const combinedTutor = subscription.items.data.some(item=>aiTutorPrices.has(item.price.id));
        const usable = ["active", "trialing", "past_due"].includes(subscription.status)
          || (combinedTutor && subscription.status === "unpaid")
          // F02: an invoice failure changes collection status, not the verified
          // paid-through time. Keep this subscription linked for recovery.
          || (billingEnforcementEnabled() && subscription.status === "unpaid");

        const verifiedUntil = billingEnforcementEnabled() && event.type!=="customer.subscription.deleted"
          ? await verifiedPaidPeriod(stripe,subscription) : null;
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
          ...(billingEnforcementEnabled() && event.type==="customer.subscription.deleted" ? {paid_access_until:null}
              : verifiedUntil ? {paid_access_until:verifiedUntil} : {}),
          updated_at: nowIso,
        });

        if (metadataUserId) {
          // A stale event cannot take over a newer subscription for this user.
          query = query.eq("id", metadataUserId)
            .or(`stripe_subscription_id.is.null,stripe_subscription_id.eq.${subscription.id}`);
        } else if (customerId) {
          query = query.eq("stripe_customer_id", customerId);
        } else {
          query = query.eq("id", "__no_matching_profile__");
        }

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
        // A verified invoice for one customer cannot affect another customer.
        if(customerIdOf(current.customer)!==customerId)throw Error('RENEWAL_CUSTOMER_MISMATCH');
        await syncSeatSubscription(stripe,current);
        const latest=typeof current.latest_invoice==='string'?current.latest_invoice:current.latest_invoice?.id;
        // Ignore late failure notifications after Stripe already recovered.
        const isPaid=event.type==='invoice.paid'&&invoice.status==='paid'&&current.status==='active';
        const isFailed=event.type==='invoice.payment_failed'&&invoice.status!=='paid'&&
          ['past_due','unpaid'].includes(current.status);
        if(latest===invoice.id&&(isPaid||isFailed)){
          if(aiTutorInvoice&&current.items.data.some(item=>aiTutorPrices.has(item.price.id))){
            const saved=await admin.from('account_addons')
              .update({status:isPaid?'active':'past_due',updated_at:nowIso})
              .eq('stripe_subscription_id',invoiceSubscriptionId)
              .eq('stripe_customer_id',customerId).eq('addon_key','ai_tutor');
            if(saved.error)throw saved.error;
          }
          if(billingEnforcementEnabled()){
            // Candidate code: do not enable before isolated SQL and Stripe Test.
            const owner=await admin.from('profiles')
              .select('id,stripe_customer_id,stripe_subscription_id,paid_access_until')
              .eq('stripe_subscription_id',invoiceSubscriptionId)
              .eq('stripe_customer_id',customerId).maybeSingle();
            if(owner.error)throw owner.error;
            if(owner.data){
              const baseItems=current.items.data.filter(item=>Boolean(priceToPlan[item.price.id]));
              const base=baseItems.length===1?baseItems[0]:null;
              const prices=invoiceLines.map(line=>{
                const id=line?.pricing?.price_details?.price ??
                  (line as unknown as {price?:{id?:string}})?.price?.id ?? null;
                return typeof id==='string'?id:id?.id??'';
              });
              const decision=decideRenewal({
                eventType:event.type,
                invoice:{id:invoice.id!,status:invoice.status??'draft',customerId,
                  subscriptionId:invoiceSubscriptionId,billedPriceIds:prices},
                subscription:{id:current.id,customerId,
                  latestInvoiceId:latest??null,status:current.status,
                  basePriceId:base?.price.id??null,
                  basePeriodStart:base?new Date(base.current_period_start*1000).toISOString():null,
                  basePeriodEnd:base?new Date(base.current_period_end*1000).toISOString():null},
                account:{stripeSubscriptionId:owner.data.stripe_subscription_id,
                  stripeCustomerId:owner.data.stripe_customer_id,
                  paidAccessUntil:owner.data.paid_access_until},
                allowedBasePriceIds:basePriceIds
              });
              if(decision.action!=='ignore'){
                const saved=await admin.from('profiles')
                  .update({billing_status:decision.billingStatus,
                    paid_access_until:decision.paidAccessUntil,updated_at:nowIso})
                  .eq('id',owner.data.id).eq('stripe_subscription_id',invoiceSubscriptionId)
                  .eq('stripe_customer_id',customerId);
                if(saved.error)throw saved.error;
              }
            }
          }else{
            const saved=await admin.from('profiles')
              .update({billing_status:isPaid?'active':'past_due',updated_at:nowIso})
              .eq('stripe_subscription_id',invoiceSubscriptionId)
              .eq('stripe_customer_id',customerId);
            if(saved.error)throw saved.error;
          }
        }
      }
    }

    let completion=admin.from("stripe_webhook_events").update({
      status:"processed",processed_at:nowIso,last_error:null,updated_at:nowIso
    }).eq("event_id",event.id);
    if(claimAttempt!==null)completion=completion.eq("attempts",claimAttempt);
    const {data:completed,error:completeError}=await completion.select("event_id");
    if(completeError||claimAttempt!==null&&!completed?.length)
      throw completeError??Error("WEBHOOK_LEASE_LOST");

    return Response.json({ received: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Webhook processing failed";

    let failure=admin.from("stripe_webhook_events").update({
      status:"failed",last_error:message.slice(0,1000),
      updated_at:new Date().toISOString()
    }).eq("event_id",event.id);
    if(claimAttempt!==null)failure=failure.eq("attempts",claimAttempt);
    await failure;

    return new Response("Webhook processing failed", { status: 500 });
  }
}

