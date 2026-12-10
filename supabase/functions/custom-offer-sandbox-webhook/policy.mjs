// QA bundle: exact copy of lib/commercial/custom-offer-policy.mjs at f4de864. Keep synchronized; never use sandbox receipts in production.
/**
 * Negotiated company offers: commercial amounts are independent of the public
 * price catalog. This policy is pure; it cannot create Stripe objects or grants.
 * Call only with a server-persisted, owner-authorized offer and independently
 * reconciled module readiness. Never use client-submitted prices to charge.
 */
export const CUSTOM_OFFER_FLOW = 'custom-commercial-offer-v1';
export const CUSTOM_OFFER_PRODUCT = 'prod_VZwf4aZhU93GD3';
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const moduleKey = /^[a-z][a-z0-9_]{1,62}$/;
const fail = code => { throw Error(code); };
const ref = value => typeof value === 'string' ? value : value?.id;
const positive = value => Number.isSafeInteger(value) && value > 0;
const keys = value => Array.isArray(value) && value.length <= 32 &&
  value.every(k => typeof k === 'string' && moduleKey.test(k)) &&
  new Set(value).size === value.length;
export function customOfferAmounts(monthlySeatCents, seats, interval) {
  if (!positive(monthlySeatCents) || !Number.isSafeInteger(seats) || seats < 1 || seats > 100000 ||
      !['month','year'].includes(interval)) fail('CUSTOM_OFFER_AMOUNT_INVALID');
  const unitCents = monthlySeatCents * (interval === 'year' ? 12 : 1);
  const subtotalCents = unitCents * seats;
  if (!Number.isSafeInteger(subtotalCents) || subtotalCents > 99999999) fail('CUSTOM_OFFER_AMOUNT_LIMIT');
  return {currency:'mxn', interval, quantity:seats, unitCents, subtotalCents,
    taxBehavior:'exclusive', discountPercent:0};
}
export function validateCustomOffer(offer, catalogKeys) {
  if (!offer || !uuid.test(offer.id ?? '') || !uuid.test(offer.ownerId ?? '') ||
      typeof offer.companyName !== 'string' || !offer.companyName.trim() || offer.companyName.length > 200 ||
      !keys(offer.coreModules) || !keys(offer.extraModules) ||
      !offer.coreModules.includes('organization') ||
      offer.coreModules.some(k => offer.extraModules.includes(k)) ||
      !Array.isArray(catalogKeys) ||
      [...offer.coreModules,...offer.extraModules].some(k => !catalogKeys.includes(k)))
    fail('CUSTOM_OFFER_INVALID');
  const monthly = customOfferAmounts(offer.monthlySeatCents,offer.seats,'month');
  const annual = customOfferAmounts(offer.monthlySeatCents,offer.seats,'year');
  return {monthly,annual,moduleKeys:[...offer.coreModules,...offer.extraModules]};
}
/** A trusted readiness certificate must cover exactly the frozen offer scope,
 * not a broader public plan. The owner/tenant checks belong to the DB adapter.
 */
export function assertCustomOfferCheckoutReady(offer, binding, catalogKeys, nowMs = Date.now()) {
  const quote = validateCustomOffer(offer,catalogKeys);
  if (offer.state !== 'issued' || !Number.isFinite(Date.parse(offer.expiresAt)) ||
      Date.parse(offer.expiresAt) <= nowMs || !uuid.test(binding?.organizationId ?? '') ||
      !uuid.test(binding?.requesterId ?? '') || binding.offerId !== offer.id ||
      binding.ownerId !== offer.ownerId || binding.termsAccepted !== true ||
      binding.deliveryVerified !== true || binding.noOtherActiveOrder !== true ||
      binding.internalOrganization !== false || !Array.isArray(binding.certifiedModules) ||
      binding.certifiedModules.length > 64 || new Set(binding.certifiedModules).size !== binding.certifiedModules.length ||
      binding.certifiedModules.some(k => typeof k !== 'string' || !moduleKey.test(k)) ||
      binding.certifiedModules.length !== quote.moduleKeys.length ||
      quote.moduleKeys.some(k => !binding.certifiedModules.includes(k)))
    fail('CUSTOM_OFFER_NOT_READY');
  return quote;
}
export function customOfferStripeMetadata(offer, binding, interval, catalogKeys, nowMs = Date.now()) {
  const quote = assertCustomOfferCheckoutReady(offer,binding,catalogKeys,nowMs);
  const amount = interval === 'month' ? quote.monthly : interval === 'year' ? quote.annual : null;
  if (!amount) fail('CUSTOM_OFFER_INTERVAL_INVALID');
  return {garciloga_billing:CUSTOM_OFFER_FLOW,offer_id:offer.id,
    organization_id:binding.organizationId,requester_id:binding.requesterId,
    seat_count:String(amount.quantity),billing_interval:amount.interval,
    period_subtotal_cents:String(amount.subtotalCents)};
}
/** Verify retrieved Stripe objects, not a checkout redirect or metadata alone.
 * The caller must verify the webhook signature and persist fulfillment in an
 * atomic transaction keyed by offer ID + invoice ID. A valid receipt alone
 * cannot create a tenant or grant permissions.
 */
function verifyPaidInvoice({offer,order,subscription,invoice,catalogKeys,nowMs=Date.now()},expectedMode,expectedProduct) {
  const quote = validateCustomOffer(offer,catalogKeys);
  const amount = order?.interval === 'month' ? quote.monthly : order?.interval === 'year' ? quote.annual : null;
  const meta = subscription?.metadata;
  const item = subscription?.items?.data?.[0];
  const price = item?.price;
  const line = invoice?.lines?.data?.[0];
  const linePrice = ref(line?.pricing?.price_details?.price ?? line?.price);
  const invoiceSub = ref(invoice?.parent?.subscription_details?.subscription ?? invoice?.subscription);
  const start = line?.period?.start, end = line?.period?.end;
  const duration = end-start;
  const minDays = amount?.interval === 'year' ? 365 : 28;
  const maxDays = amount?.interval === 'year' ? 366 : 31;
  if (!amount || order.offerId !== offer.id || !uuid.test(order.organizationId ?? '') ||
      !uuid.test(order.requesterId ?? '') || !['checkout_created','paid','past_due'].includes(order.state) ||
      !order.checkoutSessionId?.startsWith('cs_') || !order.priceId?.startsWith('price_') ||
      !order.subscriptionId || !order.customerId ||
      meta?.garciloga_billing !== CUSTOM_OFFER_FLOW || meta.offer_id !== offer.id ||
      meta.organization_id !== order.organizationId || meta.requester_id !== order.requesterId ||
      meta.billing_interval !== amount.interval || meta.seat_count !== String(amount.quantity) ||
      meta.period_subtotal_cents !== String(amount.subtotalCents) ||
      subscription?.livemode !== expectedMode || subscription.id !== order.subscriptionId ||
      ref(subscription.customer) !== order.customerId || subscription.items?.has_more ||
      subscription.items?.data?.length !== 1 || item.quantity !== amount.quantity ||
      price?.livemode !== expectedMode || price.id !== order.priceId || ref(price.product) !== expectedProduct ||
      price.currency !== 'mxn' || price.unit_amount !== amount.unitCents ||
      price.tax_behavior !== 'exclusive' || price.recurring?.interval !== amount.interval ||
      (price.recurring?.interval_count ?? 1) !== 1 || price.recurring?.usage_type !== 'licensed' ||
      invoice?.livemode !== expectedMode || !invoice.id?.startsWith('in_') || invoice.status !== 'paid' ||
      invoiceSub !== subscription.id || ref(invoice.customer) !== order.customerId || invoice.currency !== 'mxn' ||
      invoice.lines?.has_more || invoice.lines?.data?.length !== 1 ||
      linePrice !== price.id || line.quantity !== amount.quantity || line.amount !== amount.subtotalCents ||
      invoice.subtotal !== amount.subtotalCents || !Number.isSafeInteger(invoice.total) ||
      invoice.total < invoice.subtotal || invoice.amount_paid !== invoice.total ||
      invoice.automatic_tax?.enabled !== true || invoice.automatic_tax?.status !== 'complete' ||
      (invoice.total_discount_amounts ?? []).some(d => d.amount !== 0) ||
      !Number.isSafeInteger(start) || !Number.isSafeInteger(end) || end*1000 <= nowMs ||
      duration < minDays*86400 || duration > maxDays*86400)
    fail('CUSTOM_OFFER_PAYMENT_MISMATCH');
  return {offerId:offer.id,organizationId:order.organizationId,invoiceId:invoice.id,
    subscriptionId:subscription.id,customerId:order.customerId,quantity:amount.quantity,
    moduleKeys:quote.moduleKeys,subtotalCents:amount.subtotalCents,totalCents:invoice.total,
    paidUntil:new Date(end*1000).toISOString()};
}

/** Production verification cannot accept sandbox evidence. */
export function verifyCustomOfferPaidInvoice(input) {
  return verifyPaidInvoice(input,true,CUSTOM_OFFER_PRODUCT);
}
/** Read-only sandbox evidence validation. Never call the provisioning RPCs
 * using this receipt. The production verifier remains hard-bound to live mode. */
export function verifyCustomOfferSandboxPaidInvoice(input,productId) {
  if(typeof productId!=='string'||!/^prod_[A-Za-z0-9]+$/.test(productId)||productId===CUSTOM_OFFER_PRODUCT)
    fail('CUSTOM_OFFER_SANDBOX_PRODUCT_INVALID');
  return verifyPaidInvoice(input,false,productId);
}
