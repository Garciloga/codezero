import 'server-only';
import Stripe from 'stripe';
import {createAdminSupabase} from './admin';
import {isUuid} from './workspace-sandbox';
import {reviewOwnerDetail} from './enterprise-quote-owner-review-server';
import {enterpriseQaV2SeatOwnerReviewEnabled} from './enterprise-qa-v2-seat-actions-server';
import {qaV2SeatInvoiceMetadata} from './enterprise-qa-v2-seat-invoice-policy.ts';
import {reviewEnterpriseQaSeatProrationPrice} from './enterprise-qa-seat-proration-policy.ts';

/**
 * Enterprise Modular — v2 executor for the SECOND and later sequential
 * Stripe TEST seat increases. Founder-explicit, TEST only.
 *
 * Order of guards: flags → explicit confirmation → quote still approved →
 * request + fresh owner approval (distinct from the consenting manager) →
 * annual term → recovery of an earlier reservation (never re-calls
 * Stripe) → provider GET of subscription + checkout session → fresh
 * invoice preview within approved maximum and lab cap → atomic PostgreSQL
 * reservation → second provider GET → ONE idempotent subscriptions.update.
 *
 * It never grants seats: only a signed, re-verified invoice.paid receipt
 * (see enterprise-qa-v2-seat-webhook-server) records the paid increase.
 */
export function enterpriseQaV2SeatExecutionEnabled(
 env:Record<string,string|undefined>=process.env
):boolean{
 const cap=Number(env.GARCILOGA_ENTERPRISE_QA_SEAT_V2_EXECUTION_MAX_CENTS??'0');
 return enterpriseQaV2SeatOwnerReviewEnabled(env)&&
  env.GARCILOGA_ENTERPRISE_QA_SEAT_V2_EXECUTION_SCHEMA_VERIFIED==='1'&&
  env.GARCILOGA_ENTERPRISE_QA_SEAT_V2_EXECUTION_WRITES==='1'&&
  typeof env.STRIPE_TEST_SECRET_KEY==='string'&&
  env.STRIPE_TEST_SECRET_KEY.startsWith('sk_test_')&&
  Number.isSafeInteger(cap)&&cap>0&&cap<=10000000;
}
export const QA_V2_EXECUTION_CONFIRMATION='I_AUTHORIZE_ONE_STRIPE_TEST_V2_SEAT_INCREASE';
export type QaV2ExecutionResult={
 requestId:string;sequence:number;subscriptionId:string;replayed:boolean;
 providerAttempted:boolean;requiresSignedPaymentEvidence:true;
 grantsEntitlements:false;liveCharge:false;changesLegacyContract:false;
};
const ref=(x:{id:string}|string|null|undefined)=>typeof x==='string'?x:x?.id??null;
const sid=(v:unknown,p:string)=>typeof v==='string'&&new RegExp('^'+p+'[A-Za-z0-9]+$').test(v);
const result=(r:Omit<QaV2ExecutionResult,'requiresSignedPaymentEvidence'|'grantsEntitlements'|'liveCharge'|'changesLegacyContract'>):QaV2ExecutionResult=>
 ({...r,requiresSignedPaymentEvidence:true,grantsEntitlements:false,liveCharge:false,changesLegacyContract:false});

export async function executeEnterpriseQaV2SeatIncrease(args:{
 requestId:string;organizationId:string;quoteId:string;operationKey:string;
 actorId:string;explicitTestExecutionConsent:boolean;
}):Promise<QaV2ExecutionResult>{
 if(!enterpriseQaV2SeatExecutionEnabled())throw Error('QA_V2_EXECUTION_DISABLED');
 if(![args.requestId,args.organizationId,args.quoteId,args.operationKey,args.actorId]
   .every(isUuid)||args.explicitTestExecutionConsent!==true)
  throw Error('QA_V2_EXECUTION_CONFIRMATION_REQUIRED');
 const detail=await reviewOwnerDetail(args.quoteId);
 if(!detail||detail.quote.organizationId!==args.organizationId||
    detail.quote.state!=='owner_approved'||!detail.amountVerified)
  throw Error('QA_V2_EXECUTION_QUOTE_NOT_READY');
 const admin=createAdminSupabase();
 const {data:req,error:reqError}=await admin
  .from('enterprise_modular_qa_seat_v2_requests')
  .select('request_id,organization_id,quote_id,quote_revision,sequence_no,consent_by,stripe_checkout_session_id,stripe_subscription_id,stripe_price_id,base_annual_invoice_id,predecessor_invoice_id,old_seats,requested_seats,paid_through,approved_maximum_cents,submitted_at,stripe_livemode')
  .eq('request_id',args.requestId).eq('organization_id',args.organizationId)
  .eq('quote_id',args.quoteId).maybeSingle();
 if(reqError||!req)throw Error('QA_V2_EXECUTION_REQUEST_UNAVAILABLE');
 const approvedMax=Number(req.approved_maximum_cents);
 const lab=Number(process.env.GARCILOGA_ENTERPRISE_QA_SEAT_V2_EXECUTION_MAX_CENTS);
 if(req.stripe_livemode!==false||req.quote_revision!==detail.quote.revision||
    req.consent_by===args.actorId||!Number.isSafeInteger(req.sequence_no)||
    req.sequence_no<2||req.sequence_no>100||
    !(req.requested_seats>req.old_seats)||
    !sid(req.stripe_subscription_id,'sub_')||!sid(req.stripe_price_id,'price_')||
    !sid(req.stripe_checkout_session_id,'cs_test_')||
    !sid(req.predecessor_invoice_id,'in_')||!sid(req.base_annual_invoice_id,'in_')||
    !Number.isSafeInteger(approvedMax)||approvedMax<=0||
    !(Date.parse(req.paid_through)>Date.now()))
  throw Error('QA_V2_EXECUTION_REQUEST_INVALID');
 if(approvedMax>lab)throw Error('QA_V2_EXECUTION_AMOUNT_OVER_CAP');
 const {data:review,error:reviewError}=await admin
  .from('enterprise_modular_qa_seat_v2_reviews')
  .select('owner_id,review_kind,reviewed_at').eq('request_id',req.request_id)
  .eq('organization_id',args.organizationId).maybeSingle();
 if(reviewError||!review||review.review_kind!=='approve_for_qa_review'||
    review.owner_id!==args.actorId||
    Date.parse(review.reviewed_at)<Date.now()-15*86400000||
    Date.parse(review.reviewed_at)<Date.parse(req.submitted_at))
  throw Error('QA_V2_EXECUTION_OWNER_REVIEW_REQUIRED');

 // Recovery: an existing reservation means a provider call may already
 // have happened. Return without touching Stripe; signed webhook settles.
 const {data:existing,error:existingError}=await admin
  .from('enterprise_modular_qa_seat_v2_reservations')
  .select('request_id,operation_key,owner_id,expected_provider_cents,stripe_subscription_id,sequence_no')
  .eq('request_id',req.request_id).eq('organization_id',args.organizationId).maybeSingle();
 if(existingError)throw Error('QA_V2_EXECUTION_RECOVERY_UNAVAILABLE');
 if(existing){
  if(existing.operation_key!==args.operationKey||existing.owner_id!==args.actorId||
     existing.stripe_subscription_id!==req.stripe_subscription_id||
     existing.sequence_no!==req.sequence_no)
   throw Error('QA_V2_EXECUTION_IDEMPOTENCY_CONFLICT');
  return result({requestId:req.request_id,sequence:req.sequence_no,
   subscriptionId:req.stripe_subscription_id,replayed:true,providerAttempted:false});
 }

 const key=process.env.STRIPE_TEST_SECRET_KEY;
 if(!key?.startsWith('sk_test_'))throw Error('QA_V2_EXECUTION_TEST_KEY_REQUIRED');
 const stripe=new Stripe(key);
 const [sub,session]=await Promise.all([
  stripe.subscriptions.retrieve(req.stripe_subscription_id),
  stripe.checkout.sessions.retrieve(req.stripe_checkout_session_id)
 ]);
 const item=sub.items.data[0];
 const paidThrough=Date.parse(req.paid_through);
 const scopeOk=(s:Stripe.Subscription)=>s.livemode===false&&s.status==='active'&&
  s.collection_method==='charge_automatically'&&!s.cancel_at_period_end&&
  s.pending_update===null&&s.items.data.length===1&&
  s.items.data[0]?.id===item?.id&&s.items.data[0]?.price.id===req.stripe_price_id&&
  s.items.data[0]?.price.currency==='mxn'&&
  s.items.data[0]?.price.recurring?.interval==='year'&&
  s.items.data[0]?.quantity===req.old_seats&&
  s.items.data[0]?.current_period_end*1000===paidThrough&&
  s.metadata?.type==='enterprise_modular_test'&&
  s.metadata?.organization_id===args.organizationId&&
  s.metadata?.quote_id===args.quoteId&&
  s.metadata?.quote_revision===String(req.quote_revision);
 if(!item||!scopeOk(sub)||session.livemode!==false||session.status!=='complete'||
    session.mode!=='subscription'||ref(session.subscription)!==sub.id||
    ref(session.customer)!==ref(sub.customer))
  throw Error('QA_V2_EXECUTION_PROVIDER_SCOPE_CHANGED');

 const nowSec=Math.floor(Date.now()/1000);
 const preview=await stripe.invoices.createPreview({
  subscription:sub.id,customer:ref(sub.customer)??undefined,
  subscription_details:{proration_behavior:'always_invoice',proration_date:nowSec,
   items:[{id:item.id,quantity:req.requested_seats}]}
 });
 let price:ReturnType<typeof reviewEnterpriseQaSeatProrationPrice>;
 try{
  price=reviewEnterpriseQaSeatProrationPrice({approvedMaximumCents:approvedMax,
   latestProviderAmountCents:preview.amount_due,laboratoryMaximumCents:lab,
   currency:preview.currency,livemode:preview.livemode});
 }catch{throw Error('QA_V2_EXECUTION_PRICE_CHANGED');}

 const {data:reserved,error:reserveError}=await admin.rpc(
  'enterprise_qa_seat_v2_reserve_execution',{
  p_request:req.request_id,p_org:args.organizationId,p_quote:args.quoteId,
  p_revision:req.quote_revision,p_operation:args.operationKey,p_owner:args.actorId,
  p_predecessor_invoice:req.predecessor_invoice_id,
  p_expected_cents:price.latestProviderAmountCents});
 const r=reserved as null|Record<string,unknown>;
 if(reserveError||!r||r.reserved!==true||r.requestId!==req.request_id||
    r.sequence!==req.sequence_no||r.grantsEntitlements!==false||
    typeof r.replayed!=='boolean'||typeof r.mayCallStripe!=='boolean')
  throw Error('QA_V2_EXECUTION_RESERVATION_UNAVAILABLE');
 if(r.replayed||r.mayCallStripe!==true)
  return result({requestId:req.request_id,sequence:req.sequence_no,
   subscriptionId:sub.id,replayed:true,providerAttempted:false});

 const fresh=await stripe.subscriptions.retrieve(sub.id);
 if(!scopeOk(fresh))throw Error('QA_V2_EXECUTION_RESERVATION_REQUIRES_RECONCILIATION');
 // Validates identity shape before mutating (throws on any mismatch).
 qaV2SeatInvoiceMetadata({
  organizationId:args.organizationId,quoteId:args.quoteId,
  quoteRevision:req.quote_revision,requestId:req.request_id,subscriptionId:sub.id,
  sequence:req.sequence_no,oldSeats:req.old_seats,newSeats:req.requested_seats,
  annualInvoiceId:req.base_annual_invoice_id,predecessorInvoiceId:req.predecessor_invoice_id
 });
 // The ONLY provider mutation, TEST only. Seats apply only once paid
 // (pending_if_incomplete). Stripe pending updates accept no metadata,
 // so the immutable DB reservation is the binding authority for the
 // webhook. Never retried by this code after a reservation.
 await stripe.subscriptions.update(sub.id,{
  items:[{id:item.id,quantity:req.requested_seats}],
  payment_behavior:'pending_if_incomplete',proration_behavior:'always_invoice',
  proration_date:nowSec
 },{idempotencyKey:'garciloga_qa_seat_v2_'+args.operationKey});
 return result({requestId:req.request_id,sequence:req.sequence_no,
  subscriptionId:sub.id,replayed:false,providerAttempted:true});
}
