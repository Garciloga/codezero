import pricing from './pricing-360-v2.json' with {type:'json'};
import catalog from './pricing-360-v21-live-bindings.json' with {type:'json'};
import {liveInitialBoundary} from './pricing-360-v21-live-initial.mjs';

const origin = 'https://garciloga.com';
const scope = 'garciloga_pricing_v2_1_live';
export const checkoutConsent = pricing.checkoutConsentVersion;

const uuid = x => typeof x === 'string' && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(x);
const sessionId = x => typeof x === 'string' && /^cs_live_[A-Za-z0-9]+$/.test(x);

export function liveCheckoutConfigured(env) {
  return liveInitialBoundary(env) && env.NEXT_PUBLIC_APP_URL === origin
    && env.GARCILOGA_PRICING_V21_LIVE_CHECKOUT === '1'
    && env.GARCILOGA_PRICING_V21_LIVE_TAX_VERIFIED === '1';
}

function matchesPrice(price,sku) {
  return price?.id === sku.priceId && price.product === sku.productId && price.lookup_key === sku.lookupKey
    && price.active === true && price.livemode === true && price.currency === 'mxn'
    && price.unit_amount === sku.unitAmountCents && price.tax_behavior === 'exclusive'
    && price.type === 'recurring' && price.billing_scheme === 'per_unit'
    && price.recurring?.interval === sku.interval && price.recurring.interval_count === 1
    && price.recurring.usage_type === 'licensed' && price.custom_unit_amount == null && price.transform_quantity == null
    && price.metadata?.scope === scope && price.metadata?.catalog_version === catalog.catalogVersion
    && price.metadata?.plan_key === sku.plan;
}

export async function startLiveCheckout({env,stripe,store,actor,selection,now}) {
  if (!liveCheckoutConfigured(env)) throw Error('V21_CHECKOUT_DISABLED');
  const sku = catalog.prices.find(p => p.plan === selection?.plan && p.interval === selection?.interval);
  if (!sku || !uuid(actor?.id) || !uuid(selection.organizationId) || !uuid(selection.requestKey)
    || Object.keys(selection).sort().join(',') !== 'consentVersion,interval,organizationId,plan,requestKey,seats'
    || !Number.isSafeInteger(now) || !Number.isSafeInteger(selection.seats) || selection.seats < 5
    || selection.seats > 999 || selection.consentVersion !== checkoutConsent) throw Error('V21_INVALID_SELECTION');
  const order = await store.reserve({...selection,actorId:actor.id});
  if (!uuid(order?.id) || order.actorId !== actor.id || Object.keys(selection).some(k => order[k] !== selection[k])
    || order.priceId !== sku.priceId || order.unitAmountCents !== sku.unitAmountCents
    || typeof order.customerId !== 'string' || !/^cus_[A-Za-z0-9]+$/.test(order.customerId)
    || !Number.isSafeInteger(order.expiresAt) || order.expiresAt <= now || order.expiresAt > now+7200
    || !['reserved','session_bound'].includes(order.status)) throw Error('V21_ORDER_NOT_VERIFIED');

  const [account,price,product,customer] = await Promise.all([
    stripe.accounts.retrieve(), stripe.prices.retrieve(sku.priceId), stripe.products.retrieve(sku.productId),
    stripe.customers.retrieve(order.customerId),
  ]);
  if (account?.id !== catalog.account || !matchesPrice(price,sku) || product?.id !== sku.productId
    || product.deleted === true || product.active !== true || product.livemode !== true
    || product.tax_code !== catalog.taxCode || product.metadata?.scope !== scope
    || product.metadata?.catalog_version !== catalog.catalogVersion || product.metadata?.product_key !== 'gc_360_v2_1_'+sku.plan
    || customer?.id !== order.customerId || customer.deleted === true || customer.livemode !== true
    || customer.metadata?.scope !== scope || customer.metadata?.organization_id !== order.organizationId
    || customer.address?.country !== 'MX' || !/^\d{5}$/.test(customer.address?.postal_code ?? '')) {
    throw Error('V21_PROVIDER_NOT_VERIFIED');
  }

  const metadata = {scope,catalog_version:catalog.catalogVersion,order_id:order.id,
    organization_id:order.organizationId,plan_key:sku.plan};
  let id = order.sessionId;
  if (order.status === 'reserved') {
    if (id != null || order.expiresAt < now+1860) throw Error('V21_ORDER_REVIEW_REQUIRED');
    const quote = origin+'/teams/'+order.organizationId+'/cotizador-modular';
    const created = await stripe.checkout.sessions.create({
      mode:'subscription',customer:order.customerId,client_reference_id:order.id,
      line_items:[{price:sku.priceId,quantity:order.seats}],metadata,subscription_data:{metadata},
      expires_at:order.expiresAt,automatic_tax:{enabled:true},adaptive_pricing:{enabled:false},
      allow_promotion_codes:false,billing_address_collection:'required',
      integration_identifier:'garciloga-v21-live-xvqxwhsj',
      success_url:quote+'?pago=procesando',cancel_url:quote+'?pago=cancelado',
    },{idempotencyKey:'gc-v21-live-order-'+order.id});
    if (created?.livemode !== true) throw Error('V21_SESSION_NOT_VERIFIED');
    id = created.id;
  }
  if (!sessionId(id)) throw Error('V21_SESSION_NOT_VERIFIED');
  const [session,lines] = await Promise.all([
    stripe.checkout.sessions.retrieve(id),stripe.checkout.sessions.listLineItems(id,{limit:2}),
  ]);
  const line = lines?.data?.[0];
  const subtotal = sku.unitAmountCents*order.seats;
  if (session?.id !== id || session.livemode !== true || session.status !== 'open'
    || session.payment_status !== 'unpaid' || session.mode !== 'subscription' || session.currency !== 'mxn'
    || session.customer !== order.customerId || session.client_reference_id !== order.id
    || session.expires_at !== order.expiresAt || session.subscription != null || session.invoice != null
    || session.automatic_tax?.enabled !== true || session.adaptive_pricing?.enabled !== false
    || session.allow_promotion_codes !== false || session.amount_subtotal !== subtotal
    || Object.entries(metadata).some(([k,v]) => session.metadata?.[k] !== v)
    || session.metadata?.no_entitlements === 'true' || lines?.has_more !== false
    || lines.data?.length !== 1 || line?.currency !== 'mxn' || line.quantity !== order.seats
    || line.amount_subtotal !== subtotal || !matchesPrice(line.price,sku)) throw Error('V21_SESSION_NOT_VERIFIED');
  if (typeof session.url !== 'string'
    || !/^https:\/\/checkout\.stripe\.com\/(?:c|g)\/pay\/cs_live_[A-Za-z0-9]+(?:[?#].*)?$/.test(session.url)
    || session.url.split(/[?#]/)[0].split('/').at(-1) !== id) throw Error('V21_CHECKOUT_URL_INVALID');
  const result = await store.bind({orderId:order.id,organizationId:order.organizationId,actorId:actor.id,sessionId:id});
  if (!['bound','already_bound'].includes(result)) throw Error('V21_SESSION_NOT_BOUND');
  return {url:session.url,grantsEntitlements:false};
}
