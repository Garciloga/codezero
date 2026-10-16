import Stripe from "stripe";
import {randomUUID} from "node:crypto";
import {stripeRuntimeMode} from "../../../../lib/stripe-payment-gates";
import {stripePaidInvoiceBreakdown} from "../../../../lib/stripe-finance-invoice";
import {captureStripeBalanceEvidence} from "../../../../lib/stripe-balance-capture";
import {readBoundedStripeWebhookBody} from "../../../../lib/stripe-webhook-body";
import {canBindPaidCheckout} from "../../../../lib/stripe-owner-binding";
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

function customerIdOf(value: Stripe.Subscription["customer"] | Stripe.Invoice["customer"] | Stripe.Checkout.Session["customer"]) {
  return typeof value === "string" ? value : value?.id ?? null;
}

export async function POST(req: Request) {
  const stripeSecretKey = process.env.STRIPE_SECRET_KEY;
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  const stripeMode = stripeRuntimeMode(process.env);
  if(!stripeMode)return new Response("Stripe environment unavailable",{status:503});

  if (!stripeSecretKey || !webhookSecret) {
    return new Response("Stripe not configured", { status: 503 });
  }

  const stripe = new Stripe(stripeSecretKey);
  const signature = (await headers()).get("stripe-signature");
  if(!signature||signature.length>4096)return new Response("Invalid signature",{status:400});
  const body=await readBoundedStripeWebhookBody(req);
  if(body===null)return new Response("Invalid webhook payload",{status:413});



  let event: Stripe.Event;

  try {
    event = stripe.webhooks.constructEvent(body, signature, webhookSecret);
  } catch {
    return new Response("Invalid signature", { status: 400 });
  }

  // Signed event mode must match the current isolated Stripe account mode.
  if(Boolean(event.livemode)!==(stripeMode==="live"))
    return new Response("Stripe event mode mismatch",{status:400});
  const admin = createAdminSupabase();
  const now = new Date();
  const nowIso = now.toISOString();

  // One atomic event claim. Never acknowledge in-flight duplicates with 2xx;
  // Stripe must retry if another worker has not committed the side effects.
  const lease = randomUUID();
  const {data:claim,error:claimError}=await admin.rpc("stripe_claim_webhook_event",{
    p_event_id:event.id,p_event_type:event.type,p_claim:lease
  });
  if(claimError||!claim)return new Response("Webhook claim unavailable",{status:503});
  if(claim==="processed")return Response.json({received:true,duplicate:true});
  if(claim==="busy")return new Response("Webhook in progress",{status:503,headers:{"Retry-After":"15"}});
  if(claim!=="claimed")return new Response("Invalid webhook claim",{status:503});

  try {
    await captureStripeBalanceEvidence(event,
      async transactionId=>{
        const txn=await stripe.balanceTransactions.retrieve(transactionId);
        return {id:txn.id,type:txn.type,currency:txn.currency,amount:txn.amount,
          fee:txn.fee,net:txn.net,status:txn.status,
          source:typeof txn.source==='string'?txn.source:txn.source?.id??null};
      },
      evidence=>admin.rpc('finance_record_stripe_balance',{
        p_transaction_id:evidence.transactionId,p_source_id:evidence.sourceId,
        p_kind:evidence.kind,p_amount_cents:evidence.amountCents,
        p_fee_cents:evidence.feeCents,p_net_cents:evidence.netCents,
        p_status:evidence.status
      })
    );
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
            },{idempotencyKey:`cz-ai-schedule-${event.id}`});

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
              },{idempotencyKey:`cz-ai-schedule-update-${event.id}`});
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
        const {data:boundProfile,error:boundError}=await admin.from("profiles")
          .select("id,status,stripe_customer_id,stripe_subscription_id")
          .eq("id",userId).maybeSingle();
        const checkoutCustomer=customerIdOf(session.customer);
        const checkoutSubscription=typeof session.subscription==="string"
          ?session.subscription:session.subscription?.id??null;
        if(boundError||!boundProfile||!canBindPaidCheckout({
          userId,referenceId:session.client_reference_id,customerId:checkoutCustomer,
          subscriptionId:checkoutSubscription,profile:boundProfile
        }))throw Error("STRIPE_CHECKOUT_IDENTITY_MISMATCH");
        // Conditional write prevents a parallel paid event from swapping the bound owner.
        let guardedWrite=admin.from("profiles").update({
          plan_name:plan,stripe_customer_id:checkoutCustomer,
          stripe_subscription_id:checkoutSubscription,billing_status:"active",
          stripe_cancel_at_period_end:false,updated_at:nowIso
        }).eq("id",userId).eq("status","active");
        guardedWrite=boundProfile.stripe_customer_id===null
          ?guardedWrite.is("stripe_customer_id",null)
          :guardedWrite.eq("stripe_customer_id",boundProfile.stripe_customer_id);
        guardedWrite=boundProfile.stripe_subscription_id===null
          ?guardedWrite.is("stripe_subscription_id",null)
          :guardedWrite.eq("stripe_subscription_id",boundProfile.stripe_subscription_id);
        const {data:changed,error:writeError}=await guardedWrite.select("id");
        if(writeError||changed?.length!==1)throw Error("STRIPE_CHECKOUT_BINDING_CHANGED");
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
          if(metadataUserId)target=admin.from('profiles').select('id').eq('id',metadataUserId).eq('stripe_subscription_id',subscription.id).eq('stripe_customer_id',customerId);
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

        // Never let an old subscription event overwrite a newer subscription.
        // Bootstrap ownership is established by the verified Checkout event.
        if (metadataUserId&&customerId) {
          query = query.eq("id", metadataUserId).eq("stripe_customer_id", customerId)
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
        const addonOwner=owner?.id??null; // Signed metadata alone must not grant addon ownership.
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
      if(event.type==="invoice.paid"){
        // Do not equate payments, taxes, fees or CFDI: persist source amounts only.
        const statement=stripePaidInvoiceBreakdown(invoice);
        if(!statement)throw Error("STRIPE_FINANCE_RECONCILIATION_REQUIRED");
        const {data:recorded,error:financeError}=await admin.rpc("finance_record_stripe_invoice",{
          p_invoice_id:statement.invoiceId,p_customer_id:statement.customerId,
          p_total_cents:statement.totalCents,p_base_cents:statement.baseCents,
          p_tax_cents:statement.taxCents,p_paid_cents:statement.paidCents,
          p_payment_review:statement.needsPaymentReview
        });
        if(financeError||recorded!==true)throw Error("STRIPE_FINANCE_LEDGER_UNAVAILABLE");
      }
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

    const {data:completed,error:completeError}=await admin.rpc("stripe_finish_webhook_event",{
      p_event_id:event.id,p_claim:lease,p_success:true,p_error:null
    });
    if(completeError||completed!==true)throw Error("WEBHOOK_FINISH_FAILED");

    return Response.json({ received: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Webhook processing failed";

    // Fence failed updates too; stale workers cannot overwrite the next lease.
    await admin.rpc("stripe_finish_webhook_event",{
      p_event_id:event.id,p_claim:lease,p_success:false,p_error:message.slice(0,400)
    });

    return new Response("Webhook processing failed", { status: 500 });
  }
}

