// QA ONLY. No live Stripe credentials, no production project, no email.
import Stripe from 'npm:stripe@23.1.0';
import { createClient } from 'npm:@supabase/supabase-js@2.119.0';
import { CUSTOM_OFFER_FLOW, verifyCustomOfferSandboxPaidInvoice } from './policy.mjs';

const QA_URL = 'https://lfbviwinvgcydgcpfezp.supabase.co';
const QA_PRODUCT = 'prod_VZtAAM0mPsUGVp';
const marker = '[QA CUSTOM OFFER] ';
const catalogKeys = ['organization','time_off','time_tracking','performance'];
const ref = (v: any): string | undefined => typeof v === 'string' ? v : v?.id;
const fail = (code: string): never => { throw new Error(code); };
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const response = (status: number, code: string) =>
  Response.json({code, environment:'qa'}, {status,headers:{'Cache-Control':'no-store'}});
Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') return response(405,'METHOD_NOT_ALLOWED');
  const url = Deno.env.get('SUPABASE_URL')?.replace(/\/$/,'');
  const dbKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const stripeKey = Deno.env.get('STRIPE_CUSTOM_OFFER_SANDBOX_SECRET_KEY');
  const secret = Deno.env.get('STRIPE_CUSTOM_OFFER_SANDBOX_WEBHOOK_SECRET');
  if (url !== QA_URL || !dbKey || !stripeKey?.startsWith('sk_test_') || !secret?.startsWith('whsec_') ||
      Deno.env.get('STRIPE_CUSTOM_OFFER_SANDBOX_ENABLED') !== '1') return response(503,'QA_CONFIGURATION_REQUIRED');
  const signature = req.headers.get('stripe-signature');
  if (!signature) return response(400,'SIGNATURE_REQUIRED');
  const stripe = new Stripe(stripeKey);
  let event: Stripe.Event;
  try {
    const raw = await req.text();
    if (raw.length > 1024*1024) return response(413,'EVENT_TOO_LARGE');
    event = await stripe.webhooks.constructEventAsync(raw,signature,secret,undefined,Stripe.createSubtleCryptoProvider());
  } catch { return response(400,'BAD_SIGNATURE'); }
  if (event.livemode !== false) return response(400,'LIVE_EVENT_REJECTED');
  if (event.type !== 'invoice.paid') return response(200,'IGNORED_EVENT');
  const db = createClient(QA_URL,dbKey,{auth:{autoRefreshToken:false,persistSession:false}});
  try {
    const verified = await stripe.events.retrieve(event.id);
    if (verified.livemode !== false || verified.type !== 'invoice.paid' ||
        verified.data.object.id !== event.data.object.id) fail('QA_EVENT_MISMATCH');
    const invoice = await stripe.invoices.retrieve(event.data.object.id);
    const subId = ref(invoice.parent?.subscription_details?.subscription ?? (invoice as any).subscription);
    if (!subId || invoice.livemode !== false) fail('QA_INVOICE_MISMATCH');
    const sub = await stripe.subscriptions.retrieve(subId);
    if (sub.metadata.garciloga_billing !== CUSTOM_OFFER_FLOW) return response(200,'IGNORED_FLOW');
    const offerId = sub.metadata.offer_id;
    if (!uuid.test(offerId ?? '')) fail('QA_OFFER_ID_INVALID');
    const [o,q] = await Promise.all([
      db.from('custom_commercial_offer_orders').select('offer_id,organization_id,requester_id,billing_interval,state,stripe_checkout_id,stripe_price_id,stripe_subscription_id,stripe_customer_id,new_tenant').eq('offer_id',offerId).maybeSingle(),
      db.from('custom_commercial_offers').select('id,owner_id,company_name,core_modules,extra_modules,monthly_seat_cents,seats,state,expires_at').eq('id',offerId).maybeSingle()
    ]);
    if (o.error || q.error) fail('QA_ORDER_LOOKUP_FAILED');
    if (!o.data || !q.data) return response(200,'IGNORED_UNBOUND_SANDBOX_PAYMENT');
    const order=o.data, row=q.data;
    // Only explicitly prepared disposable QA companies can be fulfilled.
    if (!row.company_name?.startsWith(marker) || order.new_tenant !== true ||
        !order.stripe_checkout_id?.startsWith('cs_test_') || !order.stripe_price_id) fail('QA_FIXTURE_REQUIRED');
    const cert=await db.from('custom_commercial_offer_certifications').select('version,revoked_at').eq('offer_id',offerId).maybeSingle();
    if (cert.error || !cert.data || cert.data.revoked_at || cert.data.version !== 'qa-sandbox-webhook-v1') fail('QA_FIXTURE_CERTIFICATE_REQUIRED');
    const customer = ref(sub.customer);
    if (!customer || (order.stripe_subscription_id && order.stripe_subscription_id !== sub.id) ||
        (order.stripe_customer_id && order.stripe_customer_id !== customer)) fail('QA_BINDING_MISMATCH');
    const [session,product,lines] = await Promise.all([
      stripe.checkout.sessions.retrieve(order.stripe_checkout_id),
      stripe.products.retrieve(QA_PRODUCT),
      stripe.checkout.sessions.listLineItems(order.stripe_checkout_id,{limit:2})
    ]);
    if (product.livemode !== false || !product.active || sub.livemode !== false ||
        session.livemode !== false || session.status !== 'complete' || session.payment_status !== 'paid' ||
        session.mode !== 'subscription' || session.client_reference_id !== offerId ||
        ref(session.subscription) !== sub.id || ref(session.customer) !== customer || session.automatic_tax?.enabled !== true)
      fail('QA_CHECKOUT_MISMATCH');
    const price=sub.items.data[0]?.price;
    if (price?.metadata?.offer_id !== offerId || price.metadata.garciloga_billing !== CUSTOM_OFFER_FLOW) fail('QA_PRICE_METADATA');
    for (const key of ['garciloga_billing','offer_id','organization_id','requester_id','seat_count','billing_interval','period_subtotal_cents'])
      if (session.metadata?.[key] !== sub.metadata[key]) fail('QA_METADATA_MISMATCH');
    const offer={id:row.id,ownerId:row.owner_id,companyName:row.company_name,coreModules:row.core_modules,
      extraModules:row.extra_modules,monthlySeatCents:row.monthly_seat_cents,seats:row.seats,state:row.state,expiresAt:row.expires_at};
    const receipt=verifyCustomOfferSandboxPaidInvoice({offer,order:{offerId,organizationId:order.organization_id,
      requesterId:order.requester_id,interval:order.billing_interval,state:order.state,checkoutSessionId:order.stripe_checkout_id,
      priceId:order.stripe_price_id,subscriptionId:sub.id,customerId:customer},subscription:sub,invoice,catalogKeys},QA_PRODUCT);
    if (lines.has_more || lines.data.length!==1 || lines.data[0].price?.id!==order.stripe_price_id ||
        lines.data[0].quantity!==receipt.quantity || lines.data[0].amount_subtotal!==receipt.subtotalCents) fail('QA_LINE_MISMATCH');
    const allocations=await stripe.invoicePayments.list({invoice:invoice.id,status:'paid',limit:2});
    const a=allocations.data[0];
    if (allocations.has_more || allocations.data.length!==1 || !a || a.livemode!==false ||
        a.status!=='paid' || a.currency!=='mxn' || ref(a.invoice)!==invoice.id || a.amount_paid!==invoice.amount_paid ||
        a.payment.type!=='payment_intent') fail('QA_ALLOCATION_MISMATCH');
    const intentId=ref(a.payment.payment_intent);
    if (!intentId) fail('QA_INTENT_MISSING');
    const intent=await stripe.paymentIntents.retrieve(intentId);
    const chargeId=ref(intent.latest_charge);
    if (!chargeId || intent.livemode!==false || intent.status!=='succeeded' || intent.currency!=='mxn' ||
        ref(intent.customer)!==customer || intent.amount_received!==invoice.amount_paid) fail('QA_INTENT_MISMATCH');
    const charge=await stripe.charges.retrieve(chargeId);
    if (charge.livemode!==false || !charge.paid || !charge.captured || charge.status!=='succeeded' ||
        charge.currency!=='mxn' || ref(charge.customer)!==customer || ref(charge.payment_intent)!==intentId ||
        charge.amount_captured!==invoice.amount_paid || charge.amount_refunded!==0 || charge.disputed) fail('QA_CHARGE_MISMATCH');
    const call=async (name:string,args:Record<string,unknown>,allowed:string[])=>{
      const r=await db.rpc(name,args);
      if(r.error || !allowed.includes(String(r.data))) fail('QA_RPC_REJECTED');
    };
    await call('custom_offer_bind_subscription',{p_offer:offerId,p_org:order.organization_id,p_checkout:order.stripe_checkout_id,
      p_price:order.stripe_price_id,p_subscription:sub.id,p_customer:customer},[offerId]);
    await call('custom_offer_record_paid',{p_offer:offerId,p_org:order.organization_id,p_invoice:invoice.id,p_event:event.id,
      p_event_created:event.created,p_subscription:sub.id,p_customer:customer,p_price:order.stripe_price_id,
      p_quantity:receipt.quantity,p_subtotal:receipt.subtotalCents,p_total:receipt.totalCents,p_amount_paid:invoice.amount_paid,
      p_until:receipt.paidUntil},['duplicate','recorded_pending_fulfillment']);
    await call('custom_offer_record_proof',{p_offer:offerId,p_invoice:invoice.id,p_intent:intent.id,p_charge:charge.id,p_amount:invoice.amount_paid},['recorded']);
    const current=await stripe.charges.retrieve(charge.id);
    if(current.livemode!==false || current.disputed || current.amount_refunded!==0) fail('QA_CHARGE_REVIEW');
    await call('custom_offer_fulfill_paid',{p_offer:offerId,p_invoice:invoice.id},['fulfilled','duplicate']);
    const [org,delivery,contract]=await Promise.all([
      db.from('organizations').select('active').eq('id',order.organization_id).maybeSingle(),
      db.from('custom_commercial_offer_deliveries').select('organization_id,seats,state,module_keys').eq('offer_id',offerId).maybeSingle(),
      db.from('organization_contracts').select('plan_name,active,seat_limit,reference').eq('organization_id',order.organization_id).eq('reference',sub.id).maybeSingle()
    ]);
    const d=delivery.data,k=contract.data;
    if(org.error || delivery.error || contract.error || org.data?.active!==true || d?.state!=='active' ||
       d.organization_id!==order.organization_id || d.seats!==offer.seats || d.module_keys?.length!==receipt.moduleKeys.length ||
       receipt.moduleKeys.some((key:string)=>!d.module_keys.includes(key)) || k?.active!==true ||
       k.plan_name!=='custom_modular' || k.seat_limit!==offer.seats) fail('QA_DELIVERY_READBACK');
    // No post-sale CRM or email in this isolated receiver.
    return response(200,'QA_SANDBOX_FULFILLED');
  } catch(e) {
    const code=e instanceof Error && /^(QA_|CUSTOM_OFFER_)[A-Z_]+$/.test(e.message)?e.message:'QA_PROVIDER_OR_DATABASE_ERROR';
    return response(500,code);
  }
});
