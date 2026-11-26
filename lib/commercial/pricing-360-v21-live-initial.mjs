import {validateLiveInitialPayment,validateLiveRenewalPayment} from './pricing-360-v21-provider-payment.mjs';
import manifest from './pricing-360-v21-live-bindings.json' with {type:'json'};
const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
const valid=(x,p)=>typeof x==='string'&&x.startsWith(p)&&/^[A-Za-z0-9_]+$/.test(x);
export function liveInitialBoundary(e){return e?.VERCEL_ENV==='production'&&e.CODEZERO_ENVIRONMENT==='production'&&e.NEXT_PUBLIC_SUPABASE_URL==='https://kwfzhpapvpdatdfwhouf.supabase.co'&&e.GARCILOGA_PRICING_V21_LIVE_WEBHOOK==='1'&&/^(?:sk|rk)_live_[A-Za-z0-9]+$/.test(e.STRIPE_SECRET_KEY??'')}
// Recognize only the exact staged v2.1 price IDs, including expanded and legacy Stripe shapes.
const v21Scope=m=>m?.scope==='garciloga_pricing_v2_1_live';
const v21Price=value=>manifest.prices.some(p=>p.priceId===(typeof value==='string'?value:value?.id));
const v21Lines=container=>Array.isArray(container?.data)&&container.data.some(i=>v21Price(i?.price)||v21Price(i?.pricing?.price_details?.price)||v21Price(i?.plan));
export function ownsV21Metadata(event){
 const x=event?.data?.object;
 return v21Scope(x?.metadata)||v21Scope(x?.parent?.subscription_details?.metadata)||v21Scope(x?.subscription_details?.metadata)||v21Scope(x?.subscription?.metadata)||v21Lines(x?.items)||v21Lines(x?.lines)||v21Lines(x?.line_items)||v21Lines(x?.subscription?.items);
}
export function requireLiveInitialOrder(bundle,o){
 const r=validateLiveInitialPayment(bundle),{event,invoice,subscription,session}=bundle;
 const sku=manifest.prices.find(x=>x.priceId===r.priceId);
 const price=subscription.items.data[0].price;
 if(!o||!uuid(o.id)||!uuid(o.organizationId)||o.livemode!==true||o.catalogVersion!==manifest.catalogVersion||!['session_bound','paid'].includes(o.status)||!sku||sku.plan!==o.plan||sku.interval!==o.interval||sku.unitAmountCents!==o.unitAmountCents||sku.productId!==o.productId||sku.productId!==price.product||price.lookup_key!==sku.lookupKey||price.metadata?.scope!=='garciloga_pricing_v2_1_live'||price.metadata?.catalog_version!==manifest.catalogVersion||price.metadata?.plan_key!==o.plan||r.customerId!==o.customerId||r.sessionId!==o.sessionId||r.priceId!==o.priceId||r.quantity!==o.seats||r.unitAmountCents!==o.unitAmountCents||r.interval!==o.interval||(o.subscriptionId&&o.subscriptionId!==r.subscriptionId)||session.client_reference_id!==o.id||!Number.isSafeInteger(event.created)||event.created<=0)throw Error('V21_ORDER_MISMATCH');
 if(![subscription.metadata,session.metadata,invoice.parent?.subscription_details?.metadata].every(m=>m?.scope==='garciloga_pricing_v2_1_live'&&m.catalog_version===manifest.catalogVersion&&m.order_id===o.id&&m.organization_id===o.organizationId&&m.plan_key===o.plan&&m.no_entitlements!=='true'))throw Error('V21_METADATA_MISMATCH');
 if(invoice.automatic_tax?.enabled!==true||invoice.automatic_tax?.status!=='complete'||r.taxNotCollecting||!invoice.total_taxes.length||invoice.total_taxes.some(t=>!['standard_rated','zero_rated','customer_exempt','product_exempt','not_subject_to_tax'].includes(t.taxability_reason)))throw Error('V21_TAX_NOT_VERIFIED');
 return {...r,orderId:o.id,organizationId:o.organizationId,paymentIntentId:bundle.intent.id,chargeId:bundle.charge.id,eventCreated:event.created,billingReason:'subscription_create',livemode:true,providerVerified:true,taxVerified:true};
}
function matchesOrderMetadata(metadata, order) {
 return v21Scope(metadata)
  && metadata.catalog_version === manifest.catalogVersion
  && metadata.order_id === order.id
  && metadata.organization_id === order.organizationId
  && metadata.plan_key === order.plan
  && metadata.no_entitlements !== 'true';
}

export function requireLiveRenewalOrder(bundle, order) {
 const receipt = validateLiveRenewalPayment(bundle);
 const {event, invoice, subscription, intent, charge} = bundle;
 const price = subscription.items.data[0].price;
 const sku = manifest.prices.find(candidate => candidate.priceId === receipt.priceId);
 if (!order || !uuid(order.id) || !uuid(order.organizationId) || order.livemode !== true
  || order.catalogVersion !== manifest.catalogVersion || order.status !== 'paid'
  || !valid(order.sessionId, 'cs_live_') || !sku || sku.plan !== order.plan
  || sku.interval !== order.interval || sku.unitAmountCents !== order.unitAmountCents
  || sku.productId !== order.productId || sku.productId !== price.product
  || price.lookup_key !== sku.lookupKey || !v21Scope(price.metadata)
  || price.metadata?.catalog_version !== manifest.catalogVersion || price.metadata?.plan_key !== order.plan
  || order.subscriptionId !== receipt.subscriptionId || order.customerId !== receipt.customerId
  || order.priceId !== receipt.priceId || order.seats !== receipt.quantity
  || order.unitAmountCents !== receipt.unitAmountCents || order.interval !== receipt.interval
  || !Number.isSafeInteger(event.created) || event.created <= 0) throw Error('V21_ORDER_MISMATCH');

 const invoiceMetadata = invoice.parent?.subscription_details?.metadata;
 if (!matchesOrderMetadata(subscription.metadata, order)
  || (invoiceMetadata && Object.keys(invoiceMetadata).length > 0 && !matchesOrderMetadata(invoiceMetadata, order))) {
  throw Error('V21_METADATA_MISMATCH');
 }
 if (invoice.automatic_tax?.enabled !== true || invoice.automatic_tax?.status !== 'complete'
  || !invoice.total_taxes.length || invoice.total_taxes.some(tax => ![
   'standard_rated', 'zero_rated', 'customer_exempt', 'product_exempt', 'not_subject_to_tax'
  ].includes(tax.taxability_reason))) throw Error('V21_TAX_NOT_VERIFIED');

 return {...receipt, sessionId:order.sessionId, orderId:order.id, organizationId:order.organizationId,
  paymentIntentId:intent.id, chargeId:charge.id, eventCreated:event.created,
  billingReason:'subscription_cycle', livemode:true, providerVerified:true, taxVerified:true};
}

/** Caller MUST provide an event verified by the existing Stripe signature handler. */
export async function processSignedV21Initial({event,env,stripe,loadOrder,accept}){
 if(!ownsV21Metadata(event))return false;
 if(!liveInitialBoundary(env)||event.livemode!==true)throw Error('V21_LIVE_DISABLED');
 const object=event.data.object;
 const initial=object.billing_reason==='subscription_create';
 if(event.type!=='invoice.paid'||(!initial&&object.billing_reason!=='subscription_cycle'))throw Error('V21_LIFECYCLE_NOT_READY');
 if(!valid(object.id,'in_'))throw Error('V21_INVOICE_MISMATCH');
 const initialMetadata=object.parent?.subscription_details?.metadata;
 if(initial&&(!uuid(initialMetadata?.order_id)||!uuid(initialMetadata?.organization_id)))throw Error('V21_METADATA_MISMATCH');

 const invoice=await stripe.invoices.retrieve(object.id);
 const subId=invoice.parent?.subscription_details?.subscription;
 if(invoice.id!==object.id||invoice.billing_reason!==object.billing_reason||!valid(subId,'sub_'))throw Error('V21_INVOICE_MISMATCH');
 const subscription=await stripe.subscriptions.retrieve(subId);
 if(subscription.id!==subId)throw Error('V21_INVOICE_MISMATCH');
 const metadata=initial?initialMetadata:subscription.metadata;
 if(!uuid(metadata?.order_id)||!uuid(metadata?.organization_id))throw Error('V21_METADATA_MISMATCH');

 const order=await loadOrder(metadata.order_id,metadata.organization_id);
 if(!order||order.id!==metadata.order_id||order.organizationId!==metadata.organization_id||!valid(order.sessionId,'cs_live_'))throw Error('V21_ORDER_NOT_BOUND');
 const [payments,session,sessionLines]=await Promise.all([
  stripe.invoicePayments.list({invoice:object.id,limit:2}),
  initial?stripe.checkout.sessions.retrieve(order.sessionId):null,
  initial?stripe.checkout.sessions.listLineItems(order.sessionId,{limit:2}):null
 ]);
 const pi=payments?.data?.[0]?.payment?.payment_intent;
 if(payments?.has_more!==false||payments.data?.length!==1||!valid(pi,'pi_'))throw Error('V21_PAYMENT_MISMATCH');
 const intent=await stripe.paymentIntents.retrieve(pi);
 if(intent.id!==pi||!valid(intent.latest_charge,'ch_'))throw Error('V21_CHARGE_MISMATCH');
 const charge=await stripe.charges.retrieve(intent.latest_charge);
 const bundle={event,invoice,subscription,session,sessionLines,payments,intent,charge};
 const receipt=initial?requireLiveInitialOrder(bundle,order):requireLiveRenewalOrder(bundle,order);
 const result=await accept({...receipt,signatureVerified:true});
 if(!['license_active','duplicate'].includes(result?.outcome)||result.orderId!==order.id||result.invoiceId!==invoice.id)throw Error('V21_COMMIT_NOT_CONFIRMED');
 return true;
}
