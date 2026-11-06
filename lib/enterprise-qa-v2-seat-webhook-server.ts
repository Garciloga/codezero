import 'server-only';
import Stripe from 'stripe';
import {createAdminSupabase} from './admin';
import {isUuid} from './workspace-sandbox';
import {enterpriseInvoiceSubscriptionSnapshot} from './enterprise-qa-seat-invoice-metadata.ts';
import {enterpriseQaV2SeatExecutionEnabled} from './enterprise-qa-v2-seat-execution-server';
import {
 verifyEnterpriseQaV2SeatInvoice,qaV2MetadataConsistent,type QaV2InvoiceIdentity
} from './enterprise-qa-v2-seat-invoice-policy.ts';

/**
 * THIRD independent Stripe TEST webhook endpoint, dedicated to v2
 * sequential seat increases. Its own signing secret (no fallback to v1 or
 * the annual handler secret). Never mutates Stripe, never grants seats:
 * it appends ONE immutable receipt through the SECURITY DEFINER writer
 * enterprise_qa_seat_v2_record_receipt, which re-validates in SQL.
 */
export function enterpriseQaV2SeatWebhookEnabled(
 env:Record<string,string|undefined>=process.env
):boolean{
 return enterpriseQaV2SeatExecutionEnabled(env)&&
  env.GARCILOGA_ENTERPRISE_QA_SEAT_V2_RECEIPTS_SCHEMA_VERIFIED==='1'&&
  env.GARCILOGA_ENTERPRISE_QA_SEAT_V2_WEBHOOKS==='1'&&
  typeof env.STRIPE_TEST_SEAT_V2_WEBHOOK_SECRET==='string'&&
  env.STRIPE_TEST_SEAT_V2_WEBHOOK_SECRET.startsWith('whsec_')&&
  env.STRIPE_TEST_SEAT_V2_WEBHOOK_SECRET!==env.STRIPE_TEST_SEAT_AMENDMENT_WEBHOOK_SECRET&&
  env.STRIPE_TEST_SEAT_V2_WEBHOOK_SECRET!==env.STRIPE_TEST_WEBHOOK_SECRET;
}
export type QaV2WebhookResult={
 received:true;ignored?:true;duplicate?:true;recorded?:'seat_increase_v2_paid_test';
 sequence?:number;createsCharge:false;mutatesSubscription:false;grantsEntitlements:false;
};
const base={received:true as const,createsCharge:false as const,
 mutatesSubscription:false as const,grantsEntitlements:false as const};
/** Thrown when the event is valid but must be re-delivered later. */
export class QaV2DeferredEvent extends Error{}
const ref=(v:{id:string}|string|null|undefined)=>typeof v==='string'?v:v?.id??null;

export async function handleVerifiedQaV2SeatEvent(
 stripe:Stripe,event:Stripe.Event
):Promise<QaV2WebhookResult>{
 if(!enterpriseQaV2SeatWebhookEnabled())throw Error('QA_V2_WEBHOOK_DISABLED');
 if(event.livemode)throw Error('LIVE_EVENT_FORBIDDEN');
 if(event.type!=='invoice.paid')return {...base,ignored:true};
 const notified=event.data.object as Stripe.Invoice;
 if(notified.billing_reason!=='subscription_update')return {...base,ignored:true};
 if(!/^evt_[A-Za-z0-9]+$/.test(event.id)||!/^in_[A-Za-z0-9]+$/.test(notified.id??''))
  throw Error('QA_V2_EVENT_ID_INVALID');
 const subId=ref(notified.parent?.subscription_details?.subscription);
 if(!subId||!/^sub_[A-Za-z0-9]+$/.test(subId))throw Error('QA_V2_SUBSCRIPTION_MISSING');
 const admin=createAdminSupabase();
 // The newest unsettled reservation for this subscription is the only
 // candidate. No reservation → not a v2 invoice (v1 endpoint owns seq 1).
 const {data:reservations,error:resError}=await admin
  .from('enterprise_modular_qa_seat_v2_reservations')
  .select('request_id,organization_id,quote_id,quote_revision,sequence_no,stripe_subscription_id,stripe_price_id,base_annual_invoice_id,predecessor_invoice_id,old_seats,requested_seats,expected_provider_cents,reserved_at,owner_id')
  .eq('stripe_subscription_id',subId).order('sequence_no',{ascending:false}).limit(2);
 if(resError)throw Error('QA_V2_RESERVATION_READ_FAILED');
 if(!reservations?.length)return {...base,ignored:true};
 const r=reservations[0];
 if(!isUuid(r.request_id)||!isUuid(r.organization_id)||!isUuid(r.quote_id))
  throw Error('QA_V2_RESERVATION_INVALID');
 const {data:existing}=await admin.from('enterprise_modular_qa_seat_v2_receipts')
  .select('stripe_event_id,stripe_invoice_id,request_id')
  .or('stripe_event_id.eq.'+event.id+',stripe_invoice_id.eq.'+notified.id).limit(1);
 if(existing?.length){
  const x=existing[0];
  if(x.stripe_event_id===event.id&&x.stripe_invoice_id===notified.id)
   return {...base,duplicate:true};
  throw Error('QA_V2_DUPLICATE_CONFLICT');
 }
 const [{data:req},{data:review}]=await Promise.all([
  admin.from('enterprise_modular_qa_seat_v2_requests')
   .select('request_id,organization_id,paid_through,stripe_checkout_session_id,stripe_livemode')
   .eq('request_id',r.request_id).eq('organization_id',r.organization_id).maybeSingle(),
  admin.from('enterprise_modular_qa_seat_v2_reviews')
   .select('review_kind,reviewed_at,owner_id')
   .eq('request_id',r.request_id).eq('organization_id',r.organization_id).maybeSingle()
 ]);
 if(!req||req.stripe_livemode!==false||!review||
    review.review_kind!=='approve_for_qa_review'||review.owner_id!==r.owner_id)
  throw Error('QA_V2_REQUEST_OR_REVIEW_INVALID');
 // Predecessor paid-at for chronology; absent → out of order, defer.
 const pred=r.sequence_no===2?
  await admin.from('enterprise_modular_qa_seat_amendment_invoices')
   .select('invoice_paid_at').eq('stripe_invoice_id',r.predecessor_invoice_id)
   .eq('organization_id',r.organization_id).maybeSingle():
  await admin.from('enterprise_modular_qa_seat_v2_receipts')
   .select('invoice_paid_at').eq('stripe_invoice_id',r.predecessor_invoice_id)
   .eq('sequence_no',r.sequence_no-1).eq('organization_id',r.organization_id).maybeSingle();
 if(pred.error)throw Error('QA_V2_PREDECESSOR_READ_FAILED');
 if(!pred.data)throw new QaV2DeferredEvent('QA_V2_PREDECESSOR_PENDING');

 // Re-fetch from Stripe: never trust the event body for payment proof.
 const invoice=await stripe.invoices.retrieve(notified.id,{expand:['payments']});
 const sub=await stripe.subscriptions.retrieve(subId);
 const identity:QaV2InvoiceIdentity={
  organizationId:r.organization_id,quoteId:r.quote_id,quoteRevision:r.quote_revision,
  requestId:r.request_id,subscriptionId:subId,sequence:r.sequence_no,
  oldSeats:r.old_seats,newSeats:r.requested_seats,
  annualInvoiceId:r.base_annual_invoice_id,predecessorInvoiceId:r.predecessor_invoice_id
 };
 const item=sub.items.data[0];
 if(invoice.id!==notified.id||ref(invoice.parent?.subscription_details?.subscription)!==subId||
    ref(invoice.customer)!==ref(sub.customer)||sub.livemode!==false||
    sub.metadata?.type!=='enterprise_modular_test'||
    sub.metadata?.organization_id!==r.organization_id||
    sub.metadata?.quote_id!==r.quote_id||sub.items.data.length!==1||
    item?.price.id!==r.stripe_price_id||item?.quantity!==r.requested_seats||
    item.current_period_end*1000!==Date.parse(req.paid_through)||
    sub.pending_update!==null||ref(sub.latest_invoice)!==invoice.id)
  throw Error('QA_V2_PROVIDER_MISMATCH');
 if(qaV2MetadataConsistent(enterpriseInvoiceSubscriptionSnapshot(invoice),identity)==='mismatch')
  throw Error('QA_V2_SIGNED_METADATA_MISMATCH');
 const raw=invoice as Stripe.Invoice&{paid_out_of_band?:boolean;
  automatic_tax?:{status?:string|null};total_discount_amounts?:{amount:number}[];
  payments?:{data?:{payment?:{payment_intent?:string|{id:string}|null}|null;status?:string}[]}};
 const paid=(raw.payments?.data??[]).filter(p=>p.status==='paid');
 const piId=paid.length===1?ref(paid[0].payment?.payment_intent??null):null;
 const pi=piId?await stripe.paymentIntents.retrieve(piId):null;
 const receipt=verifyEnterpriseQaV2SeatInvoice({
  identity,eventId:event.id,invoiceId:invoice.id!,livemode:invoice.livemode,
  currency:invoice.currency,billingReason:invoice.billing_reason??'',
  invoiceStatus:invoice.status??'',collectionMethod:invoice.collection_method,
  paidOutOfBand:raw.paid_out_of_band===true,amountDueCents:invoice.amount_due,
  amountPaidCents:invoice.amount_paid,amountRemainingCents:invoice.amount_remaining,
  subtotalCents:invoice.subtotal,taxCents:invoice.total-invoice.subtotal,
  automaticTaxStatus:raw.automatic_tax?.status??null,
  hasDiscounts:(raw.total_discount_amounts??[]).some(x=>x.amount>0),
  paymentIntentId:pi?.id??null,paymentIntentStatus:pi?.status??null,
  paymentIntentAmountReceivedCents:pi?.amount_received??null,
  paymentIntentLivemode:pi?.livemode??null,paymentIntentCurrency:pi?.currency??null,
  eventCreatedEpochSec:event.created,
  invoicePaidAtEpochSec:invoice.status_transitions?.paid_at??0,
  reservedAtEpochMs:Date.parse(r.reserved_at),
  ownerReviewedAtEpochMs:Date.parse(review.reviewed_at),
  predecessorPaidAtEpochMs:Date.parse(pred.data.invoice_paid_at),
  paidThroughEpochMs:Date.parse(req.paid_through),
  expectedProviderCents:Number(r.expected_provider_cents),signatureVerified:true
 },Date.now());
 const {data,error}=await admin.rpc('enterprise_qa_seat_v2_record_receipt',{
  p_event:event.id,p_invoice:invoice.id,p_request:r.request_id,p_org:r.organization_id,
  p_paid_through:req.paid_through,
  p_paid_at:new Date(invoice.status_transitions!.paid_at!*1000).toISOString(),
  p_event_at:new Date(event.created*1000).toISOString(),
  p_due:invoice.amount_due,p_paid:receipt.paidCents
 });
 if(error){
  if(/PREDECESSOR_PENDING/.test(error.message??''))
   throw new QaV2DeferredEvent('QA_V2_PREDECESSOR_PENDING');
  throw Error('QA_V2_RECEIPT_WRITER_REJECTED');
 }
 const out=data as Record<string,unknown>|null;
 if(!out||out.requestId!==r.request_id||out.grantsEntitlements!==false)
  throw Error('QA_V2_RECEIPT_INVALID');
 if(out.duplicate===true)return {...base,duplicate:true,sequence:r.sequence_no};
 return {...base,recorded:'seat_increase_v2_paid_test',sequence:r.sequence_no};
}
