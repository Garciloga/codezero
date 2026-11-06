import 'server-only';
import {createAdminSupabase} from './admin';
import {isUuid,workspaceSandboxEnabled} from './workspace-sandbox';
import {enterpriseTestSeatPreviewEnabled,previewEnterpriseTestSeatChange}
 from './enterprise-test-seat-amendment-preview-server';
import {enterpriseQuoteReviewEnabled,reviewOwnerDetail}
 from './enterprise-quote-owner-review-server';
import {
 requireEnterpriseQaSeatRequest,reviewEnterpriseQaSeatRequest,
 type SeatChangeRequestSummary
} from './enterprise-qa-seat-request-policy.ts';

/**
 * Both QA schema and privileged writes are separately disabled by default.
 * No production writes, Live Stripe API or entitlement mutation.
 */
export function enterpriseQaSeatRequestsEnabled(
 env:Record<string,string|undefined>=process.env
):boolean{
 return workspaceSandboxEnabled(env)&&enterpriseTestSeatPreviewEnabled(env)&&
  env.GARCILOGA_ENTERPRISE_QA_SEAT_REQUEST_SCHEMA_VERIFIED==='1'&&
  env.GARCILOGA_ENTERPRISE_QA_SEAT_REQUEST_WRITES==='1';
}
export function enterpriseQaSeatOwnerDecisionsEnabled(
 env:Record<string,string|undefined>=process.env
):boolean{
 return enterpriseQaSeatRequestsEnabled(env)&&enterpriseQuoteReviewEnabled(env)&&
  env.GARCILOGA_ENTERPRISE_QA_SEAT_OWNER_REVIEW==='1';
}
type SeatRequestWrite={
 requestId:string;status:'submitted'|'approved_for_qa_review'|'rejected';
 replayed:boolean;canApply:false;
};
function verifiedWrite(data:unknown,requestId:string,status:SeatRequestWrite['status']):SeatRequestWrite{
 if(!data||typeof data!=='object')throw Error('QA_SEAT_REQUEST_WRITE_INVALID');
 const row=data as Record<string,unknown>;
 if(row.requestId!==requestId||row.status!==status||
    typeof row.replayed!=='boolean'||row.canApply!==false)
  throw Error('QA_SEAT_REQUEST_WRITE_MISMATCH');
 return {
  requestId,status,replayed:row.replayed,canApply:false
 };
}

/** Recomputes fresh Stripe TEST preview server-side before any QA record. */
export async function submitEnterpriseQaSeatRequest(args:{
 requestId:string;operationKey:string;organizationId:string;quoteId:string;
 actorId:string;requestedSeats:number;checkoutRequestKey?:string;
 explicitCustomerConsent:boolean;
}):Promise<SeatRequestWrite>{
 if(!enterpriseQaSeatRequestsEnabled())throw Error('QA_SEAT_REQUEST_DISABLED');
 if(![args.requestId,args.operationKey,args.organizationId,args.quoteId,args.actorId].every(isUuid)||
    (args.checkoutRequestKey!==undefined&&!isUuid(args.checkoutRequestKey))||
    !Number.isSafeInteger(args.requestedSeats)||args.requestedSeats<5||
    args.requestedSeats>100000||!args.explicitCustomerConsent)
  throw Error('QA_SEAT_REQUEST_INVALID_INPUT');
 const quote=await previewEnterpriseTestSeatChange({
  organizationId:args.organizationId,quoteId:args.quoteId,
  requestKey:args.checkoutRequestKey,actorId:args.actorId,
  requestedSeats:args.requestedSeats
 });
 if(quote.kind==='unchanged'||quote.executesBilling!==false||
    quote.grantsEntitlements!==false||quote.currency!=='mxn'||
    !Number.isSafeInteger(quote.termEndEpochMs)||
    quote.kind==='increase'&&quote.providerProrationCents===null)
  throw Error('QA_SEAT_REQUEST_PROVIDER_NOT_VERIFIED');
 const payload:SeatChangeRequestSummary={
  organizationId:args.organizationId,quoteId:args.quoteId,
  quoteRevision:quote.quoteRevision,subscriptionId:quote.subscriptionId,
  priceId:quote.stripePriceId,currentSeats:quote.currentSeats,
  requestedSeats:quote.requestedSeats,
  currentPaidThroughEpochMs:quote.termEndEpochMs,
  providerEstimateCents:quote.providerProrationCents,
  kind:quote.kind,consentedBy:args.actorId
 };
 requireEnterpriseQaSeatRequest({
  request:payload,nowEpochMs:Date.now(),
  paidPeriodVerified:true,customerConsentConfirmed:args.explicitCustomerConsent
 });
 const {data,error}=await createAdminSupabase().rpc('enterprise_qa_seat_change_submit',{
  p_request:args.requestId,p_org:args.organizationId,p_quote:args.quoteId,
  p_quote_revision:quote.quoteRevision,p_operation:args.operationKey,
  p_session:quote.checkoutSessionId,p_subscription:quote.subscriptionId,
  p_price:quote.stripePriceId,p_old_seats:quote.currentSeats,
  p_requested_seats:quote.requestedSeats,
  p_paid_through:new Date(quote.termEndEpochMs).toISOString(),
  p_estimate_cents:quote.providerProrationCents,p_actor:args.actorId
 });
 if(error)throw Error('QA_SEAT_REQUEST_PERSISTENCE_UNAVAILABLE');
 return verifiedWrite(data,args.requestId,'submitted');
}

/** Owner-only review. An approval cannot charge or update any entitlement. */
export async function decideEnterpriseQaSeatRequest(args:{
 requestId:string;operationKey:string;organizationId:string;quoteId:string;
 actorId:string;decision:'approve_for_qa_review'|'reject';reason?:string;
}):Promise<SeatRequestWrite>{
 if(!enterpriseQaSeatOwnerDecisionsEnabled())
  throw Error('QA_SEAT_OWNER_REVIEW_DISABLED');
 if(![args.requestId,args.operationKey,args.organizationId,args.quoteId,args.actorId].every(isUuid))
  throw Error('QA_SEAT_REVIEW_INVALID_INPUT');
 const quote=await reviewOwnerDetail(args.quoteId);
 if(!quote||quote.quote.organizationId!==args.organizationId||
    quote.quote.state!=='owner_approved'||!quote.amountVerified)
  throw Error('QA_SEAT_REVIEW_QUOTE_NOT_APPROVED');
 const {data:stored,error:readError}=await createAdminSupabase()
  .from('enterprise_modular_qa_seat_change_requests')
  .select('request_id,organization_id,quote_id,quote_revision,stripe_subscription_id,stripe_price_id,old_seats,requested_seats,current_paid_through,provider_estimate_cents,direction,consent_by')
  .eq('request_id',args.requestId).eq('organization_id',args.organizationId)
  .eq('quote_id',args.quoteId).maybeSingle();
 if(readError||!stored)throw Error('QA_SEAT_REVIEW_REQUEST_UNAVAILABLE');
 if(stored.quote_revision!==quote.quote.revision)
  throw Error('QA_SEAT_REVIEW_QUOTE_STALE');
 const request:SeatChangeRequestSummary={
  organizationId:stored.organization_id,quoteId:stored.quote_id,
  quoteRevision:stored.quote_revision,
  subscriptionId:stored.stripe_subscription_id,priceId:stored.stripe_price_id,
  currentSeats:stored.old_seats,requestedSeats:stored.requested_seats,
  currentPaidThroughEpochMs:Date.parse(stored.current_paid_through),
  providerEstimateCents:stored.provider_estimate_cents===null?null:
   Number(stored.provider_estimate_cents),
  kind:stored.direction,consentedBy:stored.consent_by
 };
 requireEnterpriseQaSeatRequest({
  request,nowEpochMs:Date.now(),
  paidPeriodVerified:true,customerConsentConfirmed:true
 });
 const proposed=reviewEnterpriseQaSeatRequest({
  request,reviewer:{actorId:args.actorId,isVerifiedPlatformOwner:true,
   reason:args.reason??null,decision:args.decision}
 });
 const {data,error}=await createAdminSupabase().rpc('enterprise_qa_seat_change_decide',{
  p_request:args.requestId,p_org:args.organizationId,
  p_operation:args.operationKey,p_actor:args.actorId,
  p_decision:args.decision,p_reason:proposed.reason
 });
 if(error)throw Error('QA_SEAT_REVIEW_PERSISTENCE_UNAVAILABLE');
 return verifiedWrite(data,args.requestId,proposed.status);
}

export type EnterpriseQaOwnerSeatRequest={
 requestId:string;
 organizationId:string;
 quoteId:string;
 quoteRevision:number;
 subscriptionId:string;
 priceId:string;
 oldSeats:number;
 requestedSeats:number;
 direction:'increase'|'decrease';
 estimateCents:number|null;
 paidThrough:string;
 submittedAt:string;
 status:'submitted'|'approved_for_qa_review'|'rejected';
};

export async function readEnterpriseQaOwnerSeatRequests(args:{
 quoteId:string;organizationId:string;
}):Promise<{items:EnterpriseQaOwnerSeatRequest[];truncated:boolean}>{
 if(!enterpriseQaSeatOwnerDecisionsEnabled())return {items:[],truncated:false};
 if(!isUuid(args.quoteId)||!isUuid(args.organizationId))
  throw Error('QA_SEAT_REVIEW_INVALID_INPUT');
 const quote=await reviewOwnerDetail(args.quoteId);
 if(!quote||quote.quote.organizationId!==args.organizationId)
  throw Error('QA_SEAT_REVIEW_FORBIDDEN');
 const admin=createAdminSupabase();
 const {data:rows,error}=await admin
  .from('enterprise_modular_qa_seat_change_requests')
  .select('request_id,organization_id,quote_id,quote_revision,stripe_subscription_id,stripe_price_id,old_seats,requested_seats,direction,provider_estimate_cents,current_paid_through,submitted_at')
  .eq('organization_id',args.organizationId).eq('quote_id',args.quoteId)
  .order('submitted_at',{ascending:false}).limit(26);
 if(error)throw Error('QA_SEAT_REVIEW_REQUESTS_UNAVAILABLE');
 const items=(rows??[]).slice(0,25);
 const requestIds=items.map(x=>x.request_id);
 const decisions=requestIds.length?await admin
  .from('enterprise_modular_qa_seat_change_reviews')
  .select('request_id,review_kind').eq('organization_id',args.organizationId)
  .in('request_id',requestIds).limit(26):null;
 if(decisions?.error)throw Error('QA_SEAT_REVIEW_DECISIONS_UNAVAILABLE');
 const status=new Map((decisions?.data??[]).map(x=>[
  x.request_id,x.review_kind==='reject'?'rejected':'approved_for_qa_review'
 ] as const));
 return {items:items.map(row=>{
  if(!isUuid(row.request_id)||row.organization_id!==args.organizationId||
     row.quote_id!==args.quoteId||
     !/^sub_[A-Za-z0-9]+$/.test(row.stripe_subscription_id)||
     !/^price_[A-Za-z0-9]+$/.test(row.stripe_price_id)||
     !Number.isSafeInteger(row.old_seats)||!Number.isSafeInteger(row.requested_seats)||
     !['increase','decrease'].includes(row.direction))
   throw Error('QA_SEAT_REVIEW_REQUEST_CORRUPT');
  const estimate=row.provider_estimate_cents===null?null:
   Number(row.provider_estimate_cents);
  if(estimate!==null&&(!Number.isSafeInteger(estimate)||estimate<0))
   throw Error('QA_SEAT_REVIEW_AMOUNT_CORRUPT');
  return {
   requestId:row.request_id,organizationId:row.organization_id,
   quoteId:row.quote_id,quoteRevision:row.quote_revision,
   subscriptionId:row.stripe_subscription_id,
   priceId:row.stripe_price_id,
   oldSeats:row.old_seats,requestedSeats:row.requested_seats,
   direction:row.direction as 'increase'|'decrease',
   estimateCents:estimate,paidThrough:row.current_paid_through,
   submittedAt:row.submitted_at,
   status:(status.get(row.request_id)??'submitted') as EnterpriseQaOwnerSeatRequest['status']
  };
 }),truncated:(rows?.length??0)>25};
}
