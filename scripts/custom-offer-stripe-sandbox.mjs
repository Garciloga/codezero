/**
 * Read-only evidence harness. Run against an independently created Stripe
 * sandbox checkout. Never writes Supabase, issues a charge, or sends email.
 */
import Stripe from 'stripe';
import {readFile} from 'node:fs/promises';
import {verifyCustomOfferSandboxPaidInvoice,CUSTOM_OFFER_PRODUCT} from '../lib/commercial/custom-offer-policy.mjs';

const fail=code=>{throw new Error(code)};
const ref=value=>typeof value==='string'?value:value?.id;

async function main(){
 const key=process.env.STRIPE_SANDBOX_SECRET_KEY;
 if(!key?.startsWith('sk_test_'))fail('QA_TEST_KEY_REQUIRED');
 if(process.argv.length!==3)fail('QA_FIXTURE_PATH_REQUIRED');
 const {offer,order,catalogKeys,productId,eventId}=JSON.parse(await readFile(process.argv[2],'utf8'));
 if(typeof productId!=='string'||!/^prod_[A-Za-z0-9]+$/.test(productId)||productId===CUSTOM_OFFER_PRODUCT||
    typeof eventId!=='string'||!eventId.startsWith('evt_')||
    typeof order?.checkoutSessionId!=='string'||!order.checkoutSessionId.startsWith('cs_test_'))
  fail('QA_SANDBOX_BINDING_REQUIRED');
 const stripe=new Stripe(key);
 const event=await stripe.events.retrieve(eventId);
 if(event.livemode!==false||event.type!=='invoice.paid'||!event.data.object?.id)fail('QA_PAID_EVENT_REQUIRED');
 const invoice=await stripe.invoices.retrieve(event.data.object.id);
 const subscriptionId=ref(invoice.parent?.subscription_details?.subscription??invoice.subscription);
 if(!subscriptionId||subscriptionId!==order.subscriptionId)fail('QA_SUBSCRIPTION_MISMATCH');
 const [subscription,session,product]=await Promise.all([
  stripe.subscriptions.retrieve(subscriptionId),
  stripe.checkout.sessions.retrieve(order.checkoutSessionId),
  stripe.products.retrieve(productId)
 ]);
 if(product.livemode!==false||!product.active||session.livemode!==false||session.status!=='complete'||
    session.mode!=='subscription'||session.payment_status!=='paid'||session.client_reference_id!==offer.id||
    ref(session.subscription)!==subscription.id||ref(session.customer)!==order.customerId||
    session.automatic_tax?.enabled!==true)fail('QA_CHECKOUT_MISMATCH');
 const expectedMetadata=subscription.metadata;
 for(const k of ['garciloga_billing','offer_id','organization_id','requester_id','seat_count','billing_interval','period_subtotal_cents']){
  if(session.metadata?.[k]!==expectedMetadata?.[k])fail('QA_CHECKOUT_METADATA_MISMATCH');
 }
 const receipt=verifyCustomOfferSandboxPaidInvoice({offer,order,subscription,invoice,catalogKeys},productId);
 const lines=await stripe.checkout.sessions.listLineItems(session.id,{limit:2});
 if(lines.has_more||lines.data.length!==1||lines.data[0].price?.id!==order.priceId||
    lines.data[0].quantity!==receipt.quantity||lines.data[0].amount_subtotal!==receipt.subtotalCents)
  fail('QA_CHECKOUT_LINE_MISMATCH');
 const payments=await stripe.invoicePayments.list({invoice:invoice.id,status:'paid',limit:2});
 const payment=payments.data[0];
 if(payments.has_more||payments.data.length!==1||!payment||payment.livemode!==false||
    payment.status!=='paid'||payment.currency!=='mxn'||ref(payment.invoice)!==invoice.id||
    payment.amount_paid!==invoice.amount_paid||payment.payment.type!=='payment_intent')
  fail('QA_PAYMENT_ALLOCATION_MISMATCH');
 const intentId=ref(payment.payment.payment_intent);
 if(!intentId)fail('QA_PAYMENT_INTENT_MISSING');
 const intent=await stripe.paymentIntents.retrieve(intentId);
 const chargeId=ref(intent.latest_charge);
 if(!chargeId||intent.livemode!==false||intent.status!=='succeeded'||intent.currency!=='mxn'||
    ref(intent.customer)!==order.customerId||intent.amount_received!==invoice.amount_paid)
  fail('QA_PAYMENT_INTENT_MISMATCH');
 const charge=await stripe.charges.retrieve(chargeId);
 if(charge.livemode!==false||!charge.paid||!charge.captured||charge.status!=='succeeded'||
    charge.currency!=='mxn'||ref(charge.customer)!==order.customerId||ref(charge.payment_intent)!==intentId||
    charge.amount_captured!==invoice.amount_paid||charge.amount_refunded!==0||charge.disputed)
  fail('QA_CHARGE_MISMATCH');
 console.log(JSON.stringify({result:'SANDBOX_PAYMENT_EVIDENCE_PASS',interval:order.interval,
  quantity:receipt.quantity,subtotalCents:receipt.subtotalCents,totalCents:receipt.totalCents,
  mode:'test',databaseWrites:0,liveCharges:0}));
}
main().catch(e=>{
 const code=typeof e?.message==='string'&&/^(QA_|CUSTOM_OFFER_)[A-Z_]+$/.test(e.message)?e.message:'QA_PROVIDER_OR_FIXTURE_ERROR';
 console.error(code);
 process.exitCode=1;
});
