import 'server-only';
import Stripe from 'stripe';
import {createAdminSupabase} from './admin';
import {isUuid} from './workspace-sandbox';
import {enterpriseQaSeatOwnerDecisionsEnabled} from './enterprise-qa-seat-request-server';
import {reviewOwnerDetail} from './enterprise-quote-owner-review-server';
import {readEnterpriseTestIntent} from './enterprise-test-checkout-intent-server';
import {qaSeatInvoiceMetadata} from './enterprise-qa-seat-invoice-metadata.ts';
import {reviewEnterpriseQaSeatProrationPrice} from './enterprise-qa-seat-proration-policy.ts';

/**
 * Owner-explicit QA Stripe TEST subscription increase ONLY. It never uses
 * Stripe Live, grants an entitlement, refunds, changes old contracts or
 * automatically retries a provider mutation after a lost HTTP response.
 */
export function enterpriseQaSeatTestExecutionEnabled(
 env:Record<string,string|undefined>=process.env
):boolean{
 const cap=Number(env.GARCILOGA_ENTERPRISE_QA_SEAT_TEST_EXECUTION_MAX_CENTS??'0');
 return enterpriseQaSeatOwnerDecisionsEnabled(env)&&
  env.GARCILOGA_ENTERPRISE_QA_SEAT_TEST_EXECUTION_SCHEMA_VERIFIED==='1'&&
  env.GARCILOGA_ENTERPRISE_QA_SEAT_TEST_EXECUTION_WRITES==='1'&&
  typeof env.STRIPE_TEST_SECRET_KEY==='string'&&
  env.STRIPE_TEST_SECRET_KEY.startsWith('sk_test_')&&
  Number.isSafeInteger(cap)&&cap>0&&cap<=10000000;
}
const id=(x:{id:string}|string|null|undefined)=>
 typeof x==='string'?x:x?.id??null;
const providerId=(s:string,prefix:string)=>new RegExp('^'+prefix+'[A-Za-z0-9]+$').test(s);

export type QaSeatTestExecutionResult={
 requestId:string;subscriptionId:string;replayed:boolean;
 providerAttempted:boolean;requiresSignedPaymentEvidence:true;
 canGrantLiveEntitlements:false;changesLegacyContract:false;liveCharge:false;
};
type RequestRow={
 request_id:string;organization_id:string;quote_id:string;quote_revision:number;
 consent_by:string;stripe_checkout_session_id:string;
 stripe_subscription_id:string;stripe_price_id:string;
 old_seats:number;requested_seats:number;direction:string;
 current_paid_through:string;provider_estimate_cents:number|string|null;
 stripe_livemode:boolean;
};

/** Use a fresh Stripe preview and a DB one-shot reservation before mutation. */
export async function executeEnterpriseQaSeatTestIncrease(args:{
 requestId:string;organizationId:string;quoteId:string;
 operationKey:string;actorId:string;explicitTestExecutionConsent:boolean;
}):Promise<QaSeatTestExecutionResult>{
 if(!enterpriseQaSeatTestExecutionEnabled())
  throw Error('QA_SEAT_TEST_EXECUTION_DISABLED');
 if(![args.requestId,args.organizationId,args.quoteId,args.operationKey,args.actorId]
   .every(isUuid)||args.explicitTestExecutionConsent!==true)
  throw Error('QA_SEAT_TEST_EXECUTION_CONFIRMATION_REQUIRED');

 const detail=await reviewOwnerDetail(args.quoteId);
 // A paid annual term remains the operative contract even after the
 // original offer's acceptance deadline. Quote revision and owner-approved
 // immutable snapshot must still match; term expiry is checked separately.
 if(!detail||detail.quote.organizationId!==args.organizationId||
    detail.quote.state!=='owner_approved'||!detail.amountVerified)
  throw Error('QA_SEAT_TEST_EXECUTION_QUOTE_NOT_READY');
 const admin=createAdminSupabase();
 const {data:request,error:reqError}=await admin
  .from('enterprise_modular_qa_seat_change_requests')
  .select('request_id,organization_id,quote_id,quote_revision,consent_by,stripe_checkout_session_id,stripe_subscription_id,stripe_price_id,old_seats,requested_seats,direction,current_paid_through,provider_estimate_cents,stripe_livemode')
  .eq('request_id',args.requestId).eq('organization_id',args.organizationId)
  .eq('quote_id',args.quoteId).maybeSingle();
 if(reqError||!request)throw Error('QA_SEAT_TEST_EXECUTION_REQUEST_UNAVAILABLE');
 const req=request as RequestRow;
 const estimate=Number(req.provider_estimate_cents);
 if(req.request_id!==args.requestId||req.direction!=='increase'||
    req.stripe_livemode!==false||req.quote_revision!==detail.quote.revision||
    req.consent_by===args.actorId||
    !Number.isSafeInteger(req.old_seats)||req.old_seats<5||
    !Number.isSafeInteger(req.requested_seats)||
    req.requested_seats<=req.old_seats||req.requested_seats>100000||
    !providerId(req.stripe_subscription_id,'sub_')||
    !providerId(req.stripe_price_id,'price_')||
    !/^cs_test_[A-Za-z0-9]+$/.test(req.stripe_checkout_session_id)||
    !Number.isSafeInteger(estimate)||estimate<=0||
    !Number.isFinite(Date.parse(req.current_paid_through))||
    Date.parse(req.current_paid_through)<=Date.now())
  throw Error('QA_SEAT_TEST_EXECUTION_REQUEST_INVALID');
 const max=Number(process.env.GARCILOGA_ENTERPRISE_QA_SEAT_TEST_EXECUTION_MAX_CENTS);
 if(estimate>max)throw Error('QA_SEAT_TEST_EXECUTION_AMOUNT_OVER_CAP');
 const {data:decision,error:decisionError}=await admin
  .from('enterprise_modular_qa_seat_change_reviews')
  .select('owner_id,review_kind,reviewed_at')
  .eq('request_id',req.request_id).eq('organization_id',args.organizationId)
  .maybeSingle();
 if(decisionError||!decision||
    decision.review_kind!=='approve_for_qa_review'||
    decision.owner_id!==args.actorId||
    Date.parse(decision.reviewed_at)<Date.now()-15*86400000)
  throw Error('QA_SEAT_TEST_EXECUTION_OWNER_REVIEW_REQUIRED');

 const {data:terms,error:termError}=await admin
  .from('enterprise_modular_test_paid_terms')
  .select('stripe_invoice_id,stripe_subscription_id,checkout_session_id,stripe_price_id,seat_count,paid_through,stripe_livemode')
  .eq('organization_id',args.organizationId)
  .eq('quote_id',args.quoteId).eq('quote_revision',req.quote_revision)
  .eq('checkout_session_id',req.stripe_checkout_session_id)
  .eq('stripe_subscription_id',req.stripe_subscription_id)
  .eq('stripe_price_id',req.stripe_price_id)
  .eq('seat_count',req.old_seats).eq('stripe_livemode',false)
  .in('evidence_kind',['paid_test','renewal_paid_test'])
  .gte('paid_through',req.current_paid_through)
  .order('paid_through',{ascending:false}).limit(2);
 if(termError||!terms||terms.length!==1||
    !providerId(terms[0].stripe_invoice_id,'in_'))
  throw Error('QA_SEAT_TEST_EXECUTION_PAID_ANNUAL_INVOICE_REQUIRED');
 const annualInvoiceId=terms[0].stripe_invoice_id;
 // Recover an uncertain prior attempt without re-running the provider
 // update. This check happens before the old-seat provider guard because
 // a successful first update may already have changed the quantity.
 const {data:existing,error:existingError}=await admin
  .from('enterprise_modular_qa_seat_test_execution_reservations')
  .select('request_id,organization_id,quote_id,quote_revision,operation_key,owner_id,stripe_subscription_id,original_annual_invoice_id,requested_seats,expected_provider_cents,stripe_livemode')
  .eq('request_id',req.request_id).eq('organization_id',args.organizationId)
  .maybeSingle();
 if(existingError)throw Error('QA_SEAT_TEST_EXECUTION_RECOVERY_UNAVAILABLE');
 if(existing){
  if(existing.request_id!==req.request_id||
     existing.quote_id!==args.quoteId||
     existing.quote_revision!==req.quote_revision||
     existing.operation_key!==args.operationKey||
     existing.owner_id!==args.actorId||
     existing.stripe_subscription_id!==req.stripe_subscription_id||
     existing.original_annual_invoice_id!==annualInvoiceId||
     existing.requested_seats!==req.requested_seats||
     (!Number.isSafeInteger(Number(existing.expected_provider_cents))||
      Number(existing.expected_provider_cents)<=0||
      Number(existing.expected_provider_cents)>estimate)||
     existing.stripe_livemode!==false)
   throw Error('QA_SEAT_TEST_EXECUTION_IDEMPOTENCY_CONFLICT');
  return {
   requestId:req.request_id,subscriptionId:req.stripe_subscription_id,
   replayed:true,providerAttempted:false,requiresSignedPaymentEvidence:true,
   canGrantLiveEntitlements:false,changesLegacyContract:false,liveCharge:false
  };
 }

 const key=process.env.STRIPE_TEST_SECRET_KEY;
 if(!key?.startsWith('sk_test_'))throw Error('QA_SEAT_TEST_KEY_REQUIRED');
 const stripe=new Stripe(key);
 const sub=await stripe.subscriptions.retrieve(req.stripe_subscription_id);
 const item=sub.items.data[0];
 const originalIntent=await readEnterpriseTestIntent(sub.metadata?.test_request_key??'');
 const session=await stripe.checkout.sessions.retrieve(req.stripe_checkout_session_id);
 const providerTerm=item?.current_period_end;
 const paidThrough=Date.parse(req.current_paid_through);
 if(sub.livemode!==false||sub.status!=='active'||
    sub.collection_method!=='charge_automatically'||
    sub.cancel_at_period_end||sub.pending_update!==null||
    sub.items.data.length!==1||!item||
    item.price.id!==req.stripe_price_id||
    item.price.currency!=='mxn'||item.price.recurring?.interval!=='year'||
    item.quantity!==req.old_seats||
    !Number.isSafeInteger(providerTerm)||
    providerTerm*1000!==paidThrough||
    sub.metadata?.type!=='enterprise_modular_test'||
    sub.metadata?.organization_id!==args.organizationId||
    sub.metadata?.quote_id!==args.quoteId||
    sub.metadata?.quote_revision!==String(req.quote_revision)||
    !originalIntent||
    originalIntent.organizationId!==args.organizationId||
    originalIntent.quoteId!==args.quoteId||
    originalIntent.quoteRevision!==req.quote_revision||
    originalIntent.seatCount!==req.old_seats||
    originalIntent.priceId!==req.stripe_price_id||
    originalIntent.checkoutSessionId!==req.stripe_checkout_session_id||
    session.livemode!==false||session.status!=='complete'||
    session.mode!=='subscription'||id(session.subscription)!==sub.id||
    id(session.customer)!==id(sub.customer)||
    session.metadata?.test_request_key!==originalIntent.requestKey)
  throw Error('QA_SEAT_TEST_EXECUTION_PROVIDER_SCOPE_CHANGED');

 const nowSec=Math.floor(Date.now()/1000);
 const quote=await stripe.invoices.createPreview({
  subscription:sub.id,customer:id(sub.customer)??undefined,
  subscription_details:{
   proration_behavior:'always_invoice',proration_date:nowSec,
   items:[{id:item.id,quantity:req.requested_seats}]
  }
 });
 // Stripe prorations shrink with the remaining annual term. The manager's
 // reviewed estimate is an upper limit; a fresher TEST quote may be lower.
 // Never accept a higher amount, an invalid amount or another currency.
 let settledPrice:ReturnType<typeof reviewEnterpriseQaSeatProrationPrice>;
 try{
  settledPrice=reviewEnterpriseQaSeatProrationPrice({
   approvedMaximumCents:estimate,latestProviderAmountCents:quote.amount_due,
   laboratoryMaximumCents:max,currency:quote.currency,
   livemode:quote.livemode
  });
 }catch{
  throw Error('QA_SEAT_TEST_EXECUTION_PRICE_CHANGED');
 }
 const response=await admin.rpc('enterprise_qa_seat_test_execution_reserve',{
  p_request:req.request_id,p_org:args.organizationId,p_quote:args.quoteId,
  p_revision:req.quote_revision,p_operation:args.operationKey,
  p_owner:args.actorId,p_annual_invoice:annualInvoiceId,
  p_expected_cents:settledPrice.latestProviderAmountCents
 });
 const reserved=response.data as null|Record<string,unknown>;
 if(response.error||!reserved||reserved.requestId!==req.request_id||
    reserved.reserved!==true||reserved.grantsEntitlements!==false||
    typeof reserved.replayed!=='boolean'||typeof reserved.mayCallStripe!=='boolean')
  throw Error('QA_SEAT_TEST_EXECUTION_RESERVATION_UNAVAILABLE');
 if(reserved.replayed){
  // Provider result may be unknown. Never issue another update on replay.
  if(reserved.mayCallStripe!==false)throw Error('QA_SEAT_TEST_EXECUTION_REPLAY_INVALID');
  return {
   requestId:req.request_id,subscriptionId:sub.id,
   replayed:true,providerAttempted:false,requiresSignedPaymentEvidence:true,
   canGrantLiveEntitlements:false,changesLegacyContract:false,liveCharge:false
  };
 }
 if(reserved.mayCallStripe!==true)
  throw Error('QA_SEAT_TEST_EXECUTION_RESERVATION_INVALID');
 // SECOND provider read after DB reservation: if external processes changed
 // quantity, schedule, period or scope, leave reservation for manual QA.
 const fresh=await stripe.subscriptions.retrieve(sub.id);
 if(fresh.livemode!==false||fresh.status!=='active'||
    fresh.collection_method!=='charge_automatically'||
    fresh.cancel_at_period_end||fresh.pending_update!==null||
    fresh.items.data.length!==1||
    fresh.items.data[0]?.id!==item.id||
    fresh.items.data[0]?.quantity!==req.old_seats||
    fresh.items.data[0]?.price.id!==req.stripe_price_id||
    fresh.items.data[0]?.current_period_end*1000!==paidThrough||
    fresh.metadata?.test_request_key!==originalIntent.requestKey)
  throw Error('QA_SEAT_TEST_EXECUTION_RESERVATION_REQUIRES_RECONCILIATION');
 const metadata=qaSeatInvoiceMetadata({
  organizationId:args.organizationId,quoteId:args.quoteId,
  quoteRevision:req.quote_revision,requestId:req.request_id,
  subscriptionId:sub.id,newSeats:req.requested_seats,
  annualInvoiceId
 });
 // This is the ONLY mutation in this entire module, TEST ONLY.
 // A pending update does not apply new seats until its invoice is paid.
 // The Stripe key is stable for retries at Stripe's edge, while the SQL
 // reservation guarantees we never reissue it after an uncertain response.
 await stripe.subscriptions.update(sub.id,{
  items:[{id:item.id,quantity:req.requested_seats}],
  payment_behavior:'pending_if_incomplete',
  proration_behavior:'always_invoice',
  proration_date:nowSec,
  metadata
 },{idempotencyKey:'garciloga_qa_seat_test_'+args.operationKey});
 return {
  requestId:req.request_id,subscriptionId:sub.id,
  replayed:false,providerAttempted:true,requiresSignedPaymentEvidence:true,
  canGrantLiveEntitlements:false,changesLegacyContract:false,liveCharge:false
 };
}
