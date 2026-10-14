import Stripe from "stripe";
import {syncSeatSubscription} from '../../../../lib/seat-billing';
import {cancellationAction} from '../../../../lib/cancellation-history';
import { classifySubscription, verifiedCheckoutPlan } from "../../../../lib/subscription-classification";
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

  const { data: existing, error: lookupError } = await admin
    .from("stripe_webhook_events")
    .select("event_id,status,attempts,updated_at")
    .eq("event_id", event.id)
    .maybeSingle();

  if (lookupError) return new Response("Webhook lookup failed", { status: 500 });

  if (existing?.status === "processed") {
    return Response.json({ received: true, duplicate: true });
  }

  if (
    existing?.status === "processing" &&
    existing.updated_at &&
    now.getTime() - new Date(existing.updated_at).getTime() < 5 * 60 * 1000
  ) {
    // Another worker owns this event. A 2xx acknowledgement would cause
    // Stripe to stop retrying even if that worker crashes before committing.
    return new Response("Webhook processing in progress", {
      status: 503, headers: { "Retry-After": "60" },
    });
  }

  // This claim version fences out expired/replaced workers. The conditional
  // update is one PostgREST statement, so only one competing retry may win.
  const claimedAttempt = existing ? Number(existing.attempts ?? 0) + 1 : 1;
  if (existing) {
    const { error, count } = await admin
      .from("stripe_webhook_events")
      .update({
        status: "processing",
        attempts: claimedAttempt,
        last_error: null,
        updated_at: nowIso,
      }, { count: "exact" })
      .eq("event_id", event.id)
      .eq("status", existing.status)
      .eq("attempts", existing.attempts)
      .eq("updated_at", existing.updated_at);

    if (error) return new Response("Webhook claim failed", { status: 500 });
    if (count !== 1) {
      return new Response("Webhook claim changed; retry delivery", {
        status: 503, headers: { "Retry-After": "60" },
      });
    }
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
        // Unique conflict is not proof of completion: the winner may still
        // be processing. Ask Stripe to retry, then read the persisted status.
        return new Response("Webhook claim in progress", {
          status: 503, headers: { "Retry-After": "60" },
        });
      }
      return new Response("Webhook claim failed", { status: 500 });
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
        const subscriptionId = typeof session.subscription === "string"
          ? session.subscription : session.subscription?.id ?? null;
        const customerId = customerIdOf(session.customer);

        if (subscriptionId && session.payment_status === "paid") {
          // Checkout metadata is not entitlement authority. A signed paid
          // session must match the current Stripe subscription, purchaser and
          // a single configured standalone Tutor price before any side effect.
          const purchased = await stripe.subscriptions.retrieve(subscriptionId);
          const classification = classifySubscription(purchased.items.data, priceToPlan, aiTutorPrices);
          const actualTutorPrice = purchased.items.data[0]?.price?.id ?? null;
          if (!["active", "trialing"].includes(purchased.status)
            || !customerId || customerIdOf(purchased.customer) !== customerId
            || purchased.metadata?.user_id !== userId
            || !classification.legacyTutor || classification.ambiguousBase
            || purchased.items.data.length !== 1 || !actualTutorPrice
            || !aiTutorPrices.has(actualTutorPrice)) {
            throw new Error("CHECKOUT_TUTOR_SUBSCRIPTION_UNVERIFIED");
          }

          // Do not let an old Checkout session replace a newer Tutor purchase.
          // A one-row insert is race-safe because (user_id, addon_key) is PK.
          const { data: linked, error: lookupError } = await admin
            .from("account_addons")
            .select("stripe_subscription_id,stripe_schedule_id")
            .eq("user_id", userId).eq("addon_key", "ai_tutor").maybeSingle();
          if (lookupError) throw lookupError;
          if (linked && linked.stripe_subscription_id !== subscriptionId) {
            throw new Error("CHECKOUT_TUTOR_ALREADY_LINKED");
          }

          // Reuse the provider's already attached schedule instead of losing
          // its ID in our local entitlement record. Stripe may return either
          // the schedule ID string or an expanded Schedule object.
          const providerScheduleId = typeof purchased.schedule === "string"
            ? purchased.schedule : purchased.schedule?.id ?? null;
          const grant = {
            catalog_key: "ai_tutor",
            status: "active",
            stripe_customer_id: customerId,
            current_price_id: actualTutorPrice,
            cancel_at_period_end: Boolean(purchased.cancel_at_period_end),
            ...(providerScheduleId ? { stripe_schedule_id: providerScheduleId } : {}),
            updated_at: nowIso,
          };
          if (linked) {
            const { error, count } = await admin.from("account_addons")
              .update(grant, { count: "exact" })
              .eq("user_id", userId).eq("addon_key", "ai_tutor")
              .eq("stripe_subscription_id", subscriptionId);
            if (error) throw error;
            if (count !== 1) throw new Error("CHECKOUT_TUTOR_LINK_CHANGED");
          } else {
            const { error } = await admin.from("account_addons").insert({
              user_id: userId,
              addon_key: "ai_tutor",
              stripe_subscription_id: subscriptionId,
              stripe_schedule_id: providerScheduleId,
              started_at: nowIso,
              ...grant,
            });
            // A concurrent checkout that wins the unique PK claim must never
            // be overwritten with an unconditional upsert.
            if (error) throw error;
          }

          const month1 = process.env.STRIPE_AI_TUTOR_MONTH1_PRICE_ID;
          const month3 = process.env.STRIPE_AI_TUTOR_MONTH3PLUS_PRICE_ID;
          // Only initiate the approved introductory Tutor schedule at its first
          // configured price. A replay in a later phase or a pending
          // cancellation must not reprice or reschedule the subscription.
          if (month1 && month3 && actualTutorPrice === month1
            && !purchased.cancel_at_period_end && !linked?.stripe_schedule_id
            && !purchased.schedule) {
            const schedule = await stripe.subscriptionSchedules.create(
              { from_subscription: subscriptionId },
              { idempotencyKey: `codezero-tutor-schedule-${subscriptionId}` },
            );
            if (!schedule.current_phase) throw new Error("TUTOR_SCHEDULE_PHASE_MISSING");
            const updatedSchedule = await stripe.subscriptionSchedules.update(
              schedule.id,
              {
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
              },
              { idempotencyKey: `codezero-tutor-schedule-phases-${subscriptionId}` },
            );
            const { error, count } = await admin.from("account_addons")
              .update({ stripe_schedule_id: updatedSchedule.id, updated_at: nowIso }, { count: "exact" })
              .eq("user_id", userId).eq("addon_key", "ai_tutor")
              .eq("stripe_subscription_id", subscriptionId);
            if (error) throw error;
            if (count !== 1) throw new Error("TUTOR_SCHEDULE_LINK_CHANGED");
          }
        }
      } else if (userId && validPlan && session.payment_status === "paid") {
        // A signed Stripe event still cannot promote an account based solely on
        // user-supplied or stale Checkout metadata. Confirm the actual prices.
        const subscriptionId = typeof session.subscription === "string"
          ? session.subscription : session.subscription?.id ?? null;
        if (!subscriptionId) throw new Error("CHECKOUT_BASE_SUBSCRIPTION_MISSING");
        const purchased = await stripe.subscriptions.retrieve(subscriptionId);
        // A delayed Checkout event must not restore access after cancellation,
        // nor grant access for a subscription belonging to a different customer.
        if (purchased.status !== "active" && purchased.status !== "trialing") {
          throw new Error("CHECKOUT_BASE_SUBSCRIPTION_INACTIVE");
        }
        const sessionCustomerId = customerIdOf(session.customer);
        if (!sessionCustomerId || customerIdOf(purchased.customer) !== sessionCustomerId) {
          throw new Error("CHECKOUT_BASE_CUSTOMER_MISMATCH");
        }
        if (purchased.metadata?.user_id !== userId) {
          throw new Error("CHECKOUT_BASE_USER_MISMATCH");
        }
        const verifiedPlan = verifiedCheckoutPlan(plan, purchased.items.data, priceToPlan, aiTutorPrices);
        if (!verifiedPlan) throw new Error("CHECKOUT_BASE_PRICE_PLAN_MISMATCH");
        const { error, count } = await admin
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
          }, { count: "exact" })
          .eq("id", userId)
          // Refuse a delayed Checkout event when another subscription is linked.
          .or(`stripe_subscription_id.is.null,stripe_subscription_id.eq.${subscriptionId}`);

        if (error) throw error;
        // A signed, paid Checkout event is not complete if no account was updated.
        // Keep the event retryable rather than falsely recording a successful upgrade.
        if (count !== 1) throw new Error("CHECKOUT_BASE_PROFILE_WRITE_NOT_CONFIRMED");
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
          // Checkout is the only flow allowed to attach a standalone tutor
          // subscription. A delayed lifecycle webhook must not upsert a new
          // row or replace a newer subscription based on Stripe metadata.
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
          // Checkout links the subscription first. Lifecycle notifications must
          // only update that exact link; NULL permits stale events to restore or
          // revoke entitlements after a subscription has been unlinked.
          query = query.eq("id", metadataUserId)
            .eq("stripe_subscription_id", subscription.id);
        } else if (customerId) {
          query = query.eq("stripe_customer_id", customerId)
            .eq("stripe_subscription_id", subscription.id);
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
          // Only the profile currently linked to this subscription may receive
          // a new tutor entitlement. Metadata is insufficient when a newer
          // subscription has replaced this one.
          if(tutorItem&&event.type!=="customer.subscription.deleted"&&owner?.id===addonOwner){
            const status=subscription.status==='active'?(previous?.status==='active'?'active':'incomplete'):['past_due','unpaid'].includes(subscription.status)?'past_due':'incomplete';
            const payload={user_id:addonOwner,addon_key:'ai_tutor',catalog_key:'ai_tutor',status,stripe_customer_id:customerId,stripe_subscription_id:subscription.id,stripe_subscription_item_id:tutorItem.id,current_price_id:tutorItem.price.id,cancel_at_period_end:previous?.cancel_at_period_end??false,updated_at:nowIso};
            const saved=previous
              ? await admin.from('account_addons').update(payload,{count:'exact'}).eq('user_id',addonOwner).eq('addon_key','ai_tutor').eq('stripe_subscription_id',subscription.id)
              : await admin.from('account_addons').insert(payload);
            if(saved.error)throw saved.error;
            if(previous&&saved.count!==1)throw new Error('COMBINED_TUTOR_LINK_CHANGED');
          }else if(previous&&(event.type==="customer.subscription.deleted"||!tutorItem)){const saved=await admin.from('account_addons').update({status:'canceled',stripe_subscription_item_id:null,cancel_at_period_end:false,updated_at:nowIso}).eq('user_id',addonOwner).eq('addon_key','ai_tutor').eq('stripe_subscription_id',subscription.id);if(saved.error)throw saved.error;}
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
        const latest=typeof current.latest_invoice==='string'?current.latest_invoice:current.latest_invoice?.id;
        if(latest===invoice.id && (event.type!=='invoice.paid'||invoice.status==='paid')){
        if(aiTutorInvoice && current.items.data.some(item=>aiTutorPrices.has(item.price.id))){
          const saved=await admin.from('account_addons').update({status:event.type==='invoice.paid'?'active':'past_due',updated_at:nowIso}).eq('stripe_subscription_id',invoiceSubscriptionId).eq('stripe_customer_id',customerId).eq('addon_key','ai_tutor');if(saved.error)throw saved.error;
        }
        const saved=await admin.from('profiles').update({billing_status:event.type==='invoice.paid'?'active':'past_due',updated_at:nowIso}).eq('stripe_subscription_id',invoiceSubscriptionId).eq('stripe_customer_id',customerId);if(saved.error)throw saved.error;
        }
      }
    }

    const { error: completeError, count: completedRows } = await admin
      .from("stripe_webhook_events")
      .update({
        status: "processed",
        processed_at: nowIso,
        last_error: null,
        updated_at: nowIso,
      }, { count: "exact" })
      .eq("event_id", event.id)
      .eq("status", "processing")
      .eq("attempts", claimedAttempt)
      .eq("updated_at", nowIso);

    if (completeError) throw completeError;
    if (completedRows !== 1) throw new Error("WEBHOOK_CLAIM_LOST");

    return Response.json({ received: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Webhook processing failed";

    await admin
      .from("stripe_webhook_events")
      .update({
        status: "failed",
        last_error: message.slice(0, 1000),
        updated_at: new Date().toISOString(),
      })
      // Never mark a newer worker's claim as failed when this lease expires.
      .eq("event_id", event.id)
      .eq("status", "processing")
      .eq("attempts", claimedAttempt)
      .eq("updated_at", nowIso);

    return new Response("Webhook processing failed", { status: 500 });
  }
}

