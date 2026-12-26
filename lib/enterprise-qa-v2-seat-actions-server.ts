import 'server-only';
import Stripe from 'stripe';
import {createAdminSupabase} from './admin';
import {isUuid} from './workspace-sandbox';
import {requireCustomerQuoteManager,readCustomerQuote} from './enterprise-quote-customer-server';
import {reviewOwnerDetail} from './enterprise-quote-owner-review-server';
import {enterpriseQaSeatRequestsEnabled,enterpriseQaSeatOwnerDecisionsEnabled}
 from './enterprise-qa-seat-request-server';

/**
 * Separated QA-only approval writers. Explicit flags are OFF by default.
 * This module NEVER invokes Stripe subscriptions.update or grants access.
 */
export function enterpriseQaV2SeatRequestEnabled(
 env:Record<string,string|undefined>=process.env
):boolean{
 const max=Number(env.GARCILOGA_ENTERPRISE_QA_SEAT_V2_REQUEST_MAX_CENTS??'0');
 return enterpriseQaSeatRequestsEnabled(env)&&
  env.GARCILOGA_ENTERPRISE_QA_SEAT_V2_SCHEMA_VERIFIED==='1'&&
  env.GARCILOGA_ENTERPRISE_QA_SEAT_V2_REQUEST_WRITES==='1'&&
  typeof env.STRIPE_TEST_SECRET_KEY==='string'&&
  env.STRIPE_TEST_SECRET_KEY.startsWith('sk_test_')&&
  Number.isSafeInteger(max)&&max>0&&max<=10000000;
}
export function enterpriseQaV2SeatOwnerReviewEnabled(
 env:Record<string,string|undefined>=process.env
):boolean{
 return enterpriseQaV2SeatRequestEnabled(env)&&
  enterpriseQaSeatOwnerDecisionsEnabled(env)&&
  env.GARCILOGA_ENTERPRISE_QA_SEAT_V2_OWNER_REVIEW_WRITES==='1';
}
type QaV2WriteResult={
 requestId:string;sequence:number;replayed:boolean;
 mayCallStripe:false;grantsEntitlements:false;
};
type QaV2DecisionResult={
 requestId:string;review:'approve_for_qa_review'|'reject';
 replayed:boolean;mayCallStripe:false;grantsEntitlements:false;
};
const stripeRef=(x:string|{id:string}|null|undefined)=>
 typeof x==='string'?x:x?.id??null;
const stripeId=(x:unknown,prefix:string)=>typeof x==='string'&&
 new RegExp('^'+prefix+'[A-Za-z0-9]+$').test(x);
const safeAmount=(n:unknown)=>typeof n==='number'&&
 Number.isSafeInteger(n)&&n>0;
const validDate=(v:unknown)=>typeof v==='string'&&
 Number.isFinite(Date.parse(v))&&Date.parse(v)>0;

function verifiedRequest(data:unknown,expectedId:string,sequence:number):
 QaV2WriteResult{
 if(!data||typeof data!=='object')throw Error('QA_V2_REQUEST_RECEIPT_MISSING');
 const x=data as Record<string,unknown>;
 if(x.requestId!==expectedId||x.sequence!==sequence||
    x.submitted!==true||typeof x.replayed!=='boolean'||
    x.mayCallStripe!==false||x.grantsEntitlements!==false)
  throw Error('QA_V2_REQUEST_RECEIPT_INVALID');
 return {requestId:expectedId,sequence,replayed:x.replayed,
  mayCallStripe:false,grantsEntitlements:false};
}
function verifiedDecision(data:unknown,expectedId:string,
 expected:'approve_for_qa_review'|'reject'):QaV2DecisionResult{
 if(!data||typeof data!=='object')throw Error('QA_V2_REVIEW_RECEIPT_MISSING');
 const x=data as Record<string,unknown>;
 if(x.requestId!==expectedId||x.review!==expected||
    typeof x.replayed!=='boolean'||x.mayCallStripe!==false||
    x.grantsEntitlements!==false)
  throw Error('QA_V2_REVIEW_RECEIPT_INVALID');
 return {requestId:expectedId,review:expected,replayed:x.replayed,
  mayCallStripe:false,grantsEntitlements:false};
}

/** Manager submits a NEW TEST-only reviewed increase. No Stripe mutation. */
export async function submitEnterpriseQaV2SeatRequest(args:{
 requestId:string;operationKey:string;organizationId:string;quoteId:string;
 actorId:string;newSeats:number;maximumCents:number;
 explicitConsent:boolean;
}):Promise<QaV2WriteResult>{
 if(!enterpriseQaV2SeatRequestEnabled())
  throw Error('QA_V2_REQUEST_DISABLED');
 if(![args.requestId,args.operationKey,args.organizationId,args.quoteId,args.actorId]
   .every(isUuid)||!Number.isSafeInteger(args.newSeats)||
   args.newSeats<7||args.newSeats>100000||
   !safeAmount(args.maximumCents)||
   args.maximumCents>Number(process.env.GARCILOGA_ENTERPRISE_QA_SEAT_V2_REQUEST_MAX_CENTS)||
   args.explicitConsent!==true)
  throw Error('QA_V2_REQUEST_INVALID_INPUT');
 const ctx=await requireCustomerQuoteManager(args.organizationId);
 if(ctx.user.id!==args.actorId)throw Error('QA_V2_REQUEST_MANAGER_FORBIDDEN');
 const quote=await readCustomerQuote(args.organizationId,args.quoteId);
 if(!quote||quote.state!=='owner_approved'||!quote.amountVerified)
  throw Error('QA_V2_REQUEST_QUOTE_NOT_APPROVED');
 const admin=createAdminSupabase();
 const {data:first,error:firstError}=await admin
  .from('enterprise_modular_qa_seat_amendment_invoices')
  .select('request_id,organization_id,quote_id,quote_revision,stripe_subscription_id,annual_invoice_id,stripe_invoice_id,requested_seats,paid_through,invoice_paid_at,stripe_livemode,evidence_kind')
  .eq('organization_id',args.organizationId).eq('quote_id',args.quoteId)
  .eq('quote_revision',quote.revision).eq('stripe_livemode',false)
  .limit(2);
 if(firstError||!first||first.length!==1)
  throw Error('QA_V2_REQUEST_FIRST_SIGNED_INCREASE_REQUIRED');
 const v1=first[0];
 if(v1.organization_id!==args.organizationId||v1.quote_id!==args.quoteId||
    v1.quote_revision!==quote.revision||v1.stripe_livemode!==false||
    v1.evidence_kind!=='seat_increase_paid_test'||
    !stripeId(v1.stripe_subscription_id,'sub_')||
    !stripeId(v1.annual_invoice_id,'in_')||
    !stripeId(v1.stripe_invoice_id,'in_')||
    !Number.isSafeInteger(v1.requested_seats)||v1.requested_seats<6||
    !validDate(v1.paid_through))
  throw Error('QA_V2_REQUEST_SIGNED_INCREASE_INVALID');
 const {data:annual,error:annualError}=await admin
  .from('enterprise_modular_test_paid_terms')
  .select('stripe_invoice_id,organization_id,quote_id,quote_revision,stripe_subscription_id,stripe_price_id,checkout_session_id,paid_through,seat_count,evidence_kind,stripe_livemode')
  .eq('stripe_invoice_id',v1.annual_invoice_id)
  .eq('organization_id',args.organizationId).eq('quote_id',args.quoteId)
  .eq('quote_revision',quote.revision)
  .eq('stripe_subscription_id',v1.stripe_subscription_id)
  .eq('stripe_livemode',false).limit(2);
 if(annualError||!annual||annual.length!==1)
  throw Error('QA_V2_REQUEST_ORIGINAL_ANNUAL_MISSING');
 const term=annual[0];
 if(!stripeId(term.stripe_price_id,'price_')||
    !stripeId(term.checkout_session_id,'cs_test_')||
    term.seat_count>=v1.requested_seats||
    !['paid_test','renewal_paid_test'].includes(term.evidence_kind)||
    !validDate(term.paid_through)||
    Date.parse(term.paid_through)!==Date.parse(v1.paid_through)||
    Date.parse(term.paid_through)<=Date.now())
  throw Error('QA_V2_REQUEST_ANNUAL_SCOPE_MISMATCH');

 // Recipients/identity are derived from the signed DB ledgers, NEVER from
 // browser-provided subscription IDs, prices, invoices or seat counts.
 const {data:chain,error:chainError}=await admin
  .from('enterprise_modular_qa_seat_v2_receipts')
  .select('stripe_event_id,request_id,organization_id,quote_id,quote_revision,sequence_no,stripe_subscription_id,stripe_price_id,base_annual_invoice_id,stripe_invoice_id,predecessor_invoice_id,old_seats,requested_seats,paid_through,invoice_paid_at,amount_due_cents,amount_paid_cents,stripe_livemode,evidence_kind')
  .eq('organization_id',args.organizationId).eq('quote_id',args.quoteId)
  .eq('quote_revision',quote.revision)
  .eq('stripe_subscription_id',v1.stripe_subscription_id)
  .order('sequence_no',{ascending:false}).limit(26);
 if(chainError||!chain||chain.length>25)
  throw Error('QA_V2_REQUEST_CHAIN_INCOMPLETE');
 let sequence=2,oldSeats=v1.requested_seats,
  predecessorInvoice=v1.stripe_invoice_id;
 if(chain.length){
  const last=chain[0];
  if(last.sequence_no<2||last.sequence_no>99||
     chain.length!==last.sequence_no-1||
     last.organization_id!==args.organizationId||
     last.quote_id!==args.quoteId||
     last.quote_revision!==quote.revision||
     last.stripe_subscription_id!==v1.stripe_subscription_id||
     last.stripe_price_id!==term.stripe_price_id||
     last.base_annual_invoice_id!==v1.annual_invoice_id||
     last.stripe_livemode!==false||
     last.evidence_kind!=='seat_increase_v2_paid_test'||
     !stripeId(last.stripe_invoice_id,'in_')||
     Date.parse(last.paid_through)!==Date.parse(term.paid_through))
    throw Error('QA_V2_REQUEST_CHAIN_CONFLICT');
  // Fail closed on skipped sequence or inconsistent intermediate quantities.
  const invoiceIds=new Set<string>([v1.annual_invoice_id,v1.stripe_invoice_id]);
  const eventIds=new Set<string>();
  const requestIds=new Set<string>();
  // DB rows are ordered DESC by sequence. Rebuild from oldest to newest
  // and ensure EACH paid receipt points to its exact predecessor.
  let previousInvoice=v1.stripe_invoice_id,previousSeats=v1.requested_seats,
   previousPaidAt=Date.parse(v1.invoice_paid_at);
  if(!validDate(v1.invoice_paid_at))
   throw Error('QA_V2_REQUEST_CHAIN_CONFLICT');
  for(let i=chain.length-1;i>=0;i--){
   const row=chain[i],expectedSequence=chain.length-i+1;
   const paidAt=Date.parse(row.invoice_paid_at);
   const amountDue=Number(row.amount_due_cents);
   const amountPaid=Number(row.amount_paid_cents);
   if(row.sequence_no!==expectedSequence||
      row.stripe_subscription_id!==v1.stripe_subscription_id||
      row.organization_id!==args.organizationId||
      row.quote_id!==args.quoteId||
      row.quote_revision!==quote.revision||
      row.stripe_price_id!==term.stripe_price_id||
      row.base_annual_invoice_id!==v1.annual_invoice_id||
      row.stripe_livemode!==false||
      row.evidence_kind!=='seat_increase_v2_paid_test'||
      row.predecessor_invoice_id!==previousInvoice||
      row.old_seats!==previousSeats||
      !Number.isSafeInteger(row.requested_seats)||
      row.requested_seats<=row.old_seats||row.requested_seats>100000||
      !stripeId(row.stripe_event_id,'evt_')||
      !stripeId(row.stripe_invoice_id,'in_')||
      !isUuid(row.request_id)||invoiceIds.has(row.stripe_invoice_id)||
      eventIds.has(row.stripe_event_id)||requestIds.has(row.request_id)||
      !validDate(row.invoice_paid_at)||paidAt<=previousPaidAt||
      paidAt>=Date.parse(term.paid_through)||
      !Number.isSafeInteger(amountDue)||amountDue<=0||
      amountPaid!==amountDue||
      Date.parse(row.paid_through)!==Date.parse(term.paid_through))
    throw Error('QA_V2_REQUEST_CHAIN_CONFLICT');
   invoiceIds.add(row.stripe_invoice_id);
   eventIds.add(row.stripe_event_id);
   requestIds.add(row.request_id);
   previousInvoice=row.stripe_invoice_id;
   previousSeats=row.requested_seats;
   previousPaidAt=paidAt;
  }
  sequence=last.sequence_no+1;
  oldSeats=last.requested_seats;
  predecessorInvoice=last.stripe_invoice_id;
 }
 if(args.newSeats<=oldSeats||sequence>100)
  throw Error('QA_V2_REQUEST_SEATS_INVALID');
 const key=process.env.STRIPE_TEST_SECRET_KEY;
 if(!key?.startsWith('sk_test_'))throw Error('QA_V2_TEST_KEY_REQUIRED');
 const stripe=new Stripe(key);
 const [sub,session]=await Promise.all([
  stripe.subscriptions.retrieve(v1.stripe_subscription_id),
  stripe.checkout.sessions.retrieve(term.checkout_session_id)
 ]);
 const item=sub.items.data[0];
 if(sub.livemode||sub.status!=='active'||sub.cancel_at_period_end||
    sub.pending_update!==null||sub.items.data.length!==1||!item||
    sub.metadata?.type!=='enterprise_modular_test'||
    sub.metadata?.organization_id!==args.organizationId||
    sub.metadata?.quote_id!==args.quoteId||
    sub.metadata?.quote_revision!==String(quote.revision)||
    session.livemode||session.mode!=='subscription'||session.status!=='complete'||
    stripeRef(session.subscription)!==sub.id||
    item.price.id!==term.stripe_price_id||
    item.price.recurring?.interval!=='year'||item.price.currency!=='mxn'||
    item.quantity!==oldSeats||
    item.current_period_end*1000!==Date.parse(term.paid_through))
  throw Error('QA_V2_REQUEST_STRIPE_SCOPE_CHANGED');
 const preview=await stripe.invoices.createPreview({
  customer:stripeRef(sub.customer)??undefined,subscription:sub.id,
  subscription_details:{
   proration_behavior:'always_invoice',
   items:[{id:item.id,quantity:args.newSeats}]
  }
 });
 if(preview.livemode||preview.currency!=='mxn'||
    !safeAmount(preview.amount_due)||
    preview.amount_due>args.maximumCents)
  throw Error('QA_V2_REQUEST_MAXIMUM_EXCEEDED');
 const {data,error}=await admin.rpc('enterprise_qa_seat_v2_submit',{
  p_request:args.requestId,p_org:args.organizationId,p_quote:args.quoteId,
  p_revision:quote.revision,p_sequence:sequence,
  p_operation:args.operationKey,p_manager:args.actorId,
  p_session:term.checkout_session_id,p_subscription:sub.id,
  p_price:term.stripe_price_id,
  p_annual_invoice:v1.annual_invoice_id,
  p_predecessor_invoice:predecessorInvoice,p_old_seats:oldSeats,
  p_new_seats:args.newSeats,p_paid_through:term.paid_through,
  p_approved_maximum:args.maximumCents
 });
 if(error)throw Error('QA_V2_REQUEST_DB_REJECTED');
 return verifiedRequest(data,args.requestId,sequence);
}

/** Separate verified founder approval. This endpoint cannot charge. */
export async function decideEnterpriseQaV2SeatRequest(args:{
 requestId:string;organizationId:string;quoteId:string;
 operationKey:string;actorId:string;
 decision:'approve_for_qa_review'|'reject';reason?:string;
}):Promise<QaV2DecisionResult>{
 if(!enterpriseQaV2SeatOwnerReviewEnabled())
  throw Error('QA_V2_OWNER_REVIEW_DISABLED');
 if(![args.requestId,args.organizationId,args.quoteId,args.operationKey,args.actorId]
   .every(isUuid)||!['approve_for_qa_review','reject'].includes(args.decision)||
    (args.decision==='approve_for_qa_review'&&args.reason!==undefined)||
    (args.decision==='reject'&&
      (typeof args.reason!=='string'||args.reason.length<10||
       args.reason.length>500||/[\u0000-\u001f]/.test(args.reason))))
  throw Error('QA_V2_OWNER_REVIEW_INVALID_INPUT');
 const detail=await reviewOwnerDetail(args.quoteId);
 if(!detail||detail.quote.organizationId!==args.organizationId||
    detail.quote.state!=='owner_approved'||!detail.amountVerified)
  throw Error('QA_V2_OWNER_REVIEW_FORBIDDEN');
 const admin=createAdminSupabase();
 const {data:row,error:readError}=await admin
  .from('enterprise_modular_qa_seat_v2_requests')
  .select('request_id,organization_id,quote_id,quote_revision,consent_by,submitted_at,stripe_livemode')
  .eq('request_id',args.requestId).eq('organization_id',args.organizationId)
  .eq('quote_id',args.quoteId).maybeSingle();
 if(readError||!row||row.organization_id!==args.organizationId||
    row.quote_id!==args.quoteId||row.quote_revision!==detail.quote.revision||
    row.consent_by===args.actorId||row.stripe_livemode!==false||
    !validDate(row.submitted_at)||Date.parse(row.submitted_at)<Date.now()-15*86400000)
  throw Error('QA_V2_OWNER_REVIEW_REQUEST_INVALID');
 const {data,error}=await admin.rpc('enterprise_qa_seat_v2_decide',{
  p_request:args.requestId,p_org:args.organizationId,
  p_operation:args.operationKey,p_owner:args.actorId,
  p_decision:args.decision,p_reason:args.reason??null
 });
 if(error)throw Error('QA_V2_OWNER_REVIEW_DB_REJECTED');
 return verifiedDecision(data,args.requestId,args.decision);
}
