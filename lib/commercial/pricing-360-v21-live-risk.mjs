import {liveInitialBoundary, ownsV21Metadata} from './pricing-360-v21-live-initial.mjs';

const refundEvents = new Set(['refund.created','refund.updated','refund.failed','charge.refund.updated']);
const disputeEvents = new Set([
  'charge.dispute.created','charge.dispute.updated','charge.dispute.closed',
  'charge.dispute.funds_withdrawn','charge.dispute.funds_reinstated',
]);
const safeDisputes = new Set(['won','warning_closed','prevented']);
const openDisputes = new Set([
  'warning_needs_response','warning_under_review','needs_response','under_review',
  'appeal_needs_response','appeal_under_review',
]);

function idOf(value) {
  return typeof value === 'string' ? value : value?.id;
}

function isId(value, prefix) {
  return typeof value === 'string' && value.startsWith(prefix)
    && /^[a-zA-Z0-9]+$/.test(value.slice(prefix.length));
}

function completeList(list) {
  if (list?.has_more !== false || !Array.isArray(list.data)) throw Error('V21_RISK_LIST_INCOMPLETE');
  return list.data;
}

async function hasOwnedInvoice(stripe, charge, paymentIntentId) {
  if (!isId(paymentIntentId,'pi_')) return false;
  const payments = completeList(await stripe.invoicePayments.list({
    payment:{type:'payment_intent',payment_intent:paymentIntentId},
    limit:25,
  }));
  for (const payment of payments) {
    const invoiceId = idOf(payment.invoice);
    if (payment.livemode !== true || payment.payment?.type !== 'payment_intent'
      || idOf(payment.payment.payment_intent) !== paymentIntentId || !isId(invoiceId,'in_')) {
      throw Error('V21_RISK_PAYMENT_LINK_MISMATCH');
    }
    const invoice = await stripe.invoices.retrieve(invoiceId);
    if (invoice.id !== invoiceId || invoice.livemode !== true || idOf(invoice.customer) !== idOf(charge.customer)) {
      throw Error('V21_RISK_INVOICE_LINK_MISMATCH');
    }
    if (ownsV21Metadata({data:{object:invoice}})) return true;
  }
  return false;
}

/** Called only after the webhook signature has been verified. */
export async function processSignedV21Risk({event,env,stripe,findReceipt,commit}) {
  const kind = event?.type;
  if (kind !== 'charge.refunded' && !refundEvents.has(kind) && !disputeEvents.has(kind)) return false;
  const object = event.data?.object;
  const explicitlyOwned = ownsV21Metadata(event);
  if (!liveInitialBoundary(env) || event.livemode !== true) {
    if (explicitlyOwned) throw Error('V21_LIVE_DISABLED');
    return false;
  }
  const chargeId = kind === 'charge.refunded' ? object?.id : idOf(object?.charge);
  if (!isId(chargeId,'ch_') || !isId(event.id,'evt_') || !Number.isSafeInteger(event.created) || event.created <= 0) {
    throw Error('V21_RISK_EVENT_INVALID');
  }

  const reference = await findReceipt(chargeId);
  const charge = await stripe.charges.retrieve(chargeId);
  if (charge.id !== chargeId || charge.livemode !== true) throw Error('V21_RISK_CHARGE_MISMATCH');
  const paymentIntentId = idOf(charge.payment_intent);
  if (!reference) {
    if (explicitlyOwned || await hasOwnedInvoice(stripe,charge,paymentIntentId)) {
      throw Error('V21_RISK_RECEIPT_PENDING');
    }
    return false;
  }
  if (!isId(reference.invoiceId,'in_') || !isId(paymentIntentId,'pi_') || reference.chargeId !== chargeId
    || reference.customerId !== idOf(charge.customer) || reference.paymentIntentId !== paymentIntentId
    || charge.currency !== 'mxn' || charge.paid !== true || charge.captured !== true
    || charge.amount_captured !== reference.paidCents || !Number.isSafeInteger(reference.paidCents)
    || reference.paidCents <= 0) throw Error('V21_RISK_BOUND_CHARGE_MISMATCH');

  const [refunds,disputes] = await Promise.all([
    stripe.refunds.list({charge:chargeId,limit:100}),
    stripe.disputes.list({charge:chargeId,limit:100}),
  ]);
  let refundedCents = 0;
  const refundIds = new Set();
  for (const refund of completeList(refunds)) {
    if (refund.livemode !== true || refund.currency !== 'mxn' || idOf(refund.charge) !== chargeId
      || !isId(refund.id,'re_') || refundIds.has(refund.id) || !Number.isSafeInteger(refund.amount)
      || refund.amount <= 0 || !['succeeded','pending','requires_action','failed','canceled'].includes(refund.status)) {
      throw Error('V21_RISK_REFUND_MISMATCH');
    }
    refundIds.add(refund.id);
    if (refund.status === 'succeeded') refundedCents += refund.amount;
  }

  let hasOpenDispute = false;
  let hasLostDispute = false;
  const disputeIds = new Set();
  for (const dispute of completeList(disputes)) {
    if (dispute.livemode !== true || dispute.currency !== 'mxn' || idOf(dispute.charge) !== chargeId
      || !isId(dispute.id,'du_') || disputeIds.has(dispute.id)) throw Error('V21_RISK_DISPUTE_MISMATCH');
    disputeIds.add(dispute.id);
    if (openDisputes.has(dispute.status)) hasOpenDispute = true;
    else if (dispute.status === 'lost') hasLostDispute = true;
    else if (!safeDisputes.has(dispute.status)) throw Error('V21_RISK_DISPUTE_MISMATCH');
  }
  if ((refundEvents.has(kind) && !refundIds.has(object.id))
    || (disputeEvents.has(kind) && !disputeIds.has(object.id))
    || !Number.isSafeInteger(refundedCents) || refundedCents > reference.paidCents) {
    throw Error('V21_RISK_SNAPSHOT_MISMATCH');
  }

  const result = await commit({
    ...reference,eventId:event.id,eventCreated:event.created,refundedCents,hasOpenDispute,hasLostDispute,
    signatureVerified:true,providerVerified:true,livemode:true,
  });
  if (result?.invoiceId !== reference.invoiceId || result?.orderId !== reference.orderId
    || !['recorded','duplicate','stale'].includes(result?.outcome)) throw Error('V21_RISK_COMMIT_NOT_CONFIRMED');
  return true;
}
