import 'server-only';
import Stripe from 'stripe';
import {createAdminSupabase} from './admin';
import {isUuid} from './workspace-sandbox';
import {enterpriseQaSeatOwnerDecisionsEnabled} from './enterprise-qa-seat-request-server';
import {reviewOwnerDetail} from './enterprise-quote-owner-review-server';
import {
 reviewQaSeatDecreaseBoundary,type QaSeatDecreaseReview
} from './enterprise-qa-seat-decrease-boundary-policy.ts';

/** Read-only founder QA review. No Stripe UPDATE, schedule or refund. */
export function enterpriseQaSeatDecreaseReadEnabled(
 env:Record<string,string|undefined>=process.env
):boolean{
 return enterpriseQaSeatOwnerDecisionsEnabled(env)&&
  env.GARCILOGA_ENTERPRISE_QA_SEAT_DECREASE_READ==='1'&&
  typeof env.STRIPE_TEST_SECRET_KEY==='string'&&
  env.STRIPE_TEST_SECRET_KEY.startsWith('sk_test_');
}

export async function readEnterpriseQaSeatDecreaseBoundary(args:{
 organizationId:string;quoteId:string;requestId:string;
}):Promise<QaSeatDecreaseReview|null>{
 if(!enterpriseQaSeatDecreaseReadEnabled())return null;
 if(!isUuid(args.organizationId)||!isUuid(args.quoteId)||!isUuid(args.requestId))
  throw Error('QA_SEAT_DECREASE_INVALID_SCOPE');
 const quote=await reviewOwnerDetail(args.quoteId);
 if(!quote||quote.quote.organizationId!==args.organizationId)
  throw Error('QA_SEAT_DECREASE_OWNER_SCOPE_DENIED');
 const admin=createAdminSupabase();
 const {data:req,error:reqError}=await admin
  .from('enterprise_modular_qa_seat_change_requests')
  .select('request_id,organization_id,quote_id,quote_revision,stripe_subscription_id,stripe_price_id,old_seats,requested_seats,current_paid_through,direction,consent_by,stripe_livemode')
  .eq('request_id',args.requestId).eq('organization_id',args.organizationId)
  .eq('quote_id',args.quoteId).maybeSingle();
 if(reqError||!req)throw Error('QA_SEAT_DECREASE_REQUEST_UNAVAILABLE');
 if(req.direction!=='decrease'||req.stripe_livemode!==false||
    req.quote_revision!==quote.quote.revision||
    !quote.amountVerified||quote.quote.state!=='owner_approved')
  throw Error('QA_SEAT_DECREASE_APPROVED_QUOTE_REQUIRED');

 const [{data:decision,error:decisionError},{data:terms,error:termError}]=await Promise.all([
  admin.from('enterprise_modular_qa_seat_change_reviews')
   .select('review_kind,owner_id,reviewed_at')
   .eq('request_id',args.requestId)
   .eq('organization_id',args.organizationId).maybeSingle(),
  admin.from('enterprise_modular_test_paid_terms')
   .select('stripe_invoice_id,stripe_subscription_id,stripe_price_id,seat_count,paid_through,evidence_kind,stripe_livemode,quote_revision')
   .eq('organization_id',args.organizationId).eq('quote_id',args.quoteId)
   .eq('quote_revision',req.quote_revision)
   .eq('stripe_subscription_id',req.stripe_subscription_id)
   .eq('stripe_price_id',req.stripe_price_id)
   .eq('seat_count',req.old_seats)
   .eq('paid_through',req.current_paid_through)
   .eq('stripe_livemode',false)
   .in('evidence_kind',['paid_test','renewal_paid_test'])
   .limit(2)
 ]);
 if(decisionError||termError||!terms)
  throw Error('QA_SEAT_DECREASE_EVIDENCE_UNAVAILABLE');
 const signedTerm=terms.length===1?terms[0]:null;
 const key=process.env.STRIPE_TEST_SECRET_KEY;
 if(!key?.startsWith('sk_test_'))throw Error('QA_SEAT_DECREASE_TEST_KEY_REQUIRED');
 const stripe=new Stripe(key);
 const sub=await stripe.subscriptions.retrieve(req.stripe_subscription_id);
 const item=sub.items.data[0];
 const provider={
  subscriptionId:sub.id,organizationId:sub.metadata?.organization_id??null,
  quoteId:sub.metadata?.quote_id??null,
  quoteRevision:sub.metadata?.quote_revision&&/^\d+$/.test(sub.metadata.quote_revision)?
   Number(sub.metadata.quote_revision):null,
  subscriptionType:sub.metadata?.type??null,
  priceId:sub.items.data.length===1?item?.price.id??'':'',
  status:sub.status,livemode:sub.livemode,
  pendingUpdate:sub.pending_update!==null,
  cancelAtPeriodEnd:sub.cancel_at_period_end,
  billingInterval:sub.items.data.length===1?item?.price.recurring?.interval??'':'',
  currency:sub.items.data.length===1?item?.price.currency??'':'',
  seats:sub.items.data.length===1?item?.quantity??0:0,
  currentPeriodEndEpochMs:item?.current_period_end?
   item.current_period_end*1000:0
 };
 return reviewQaSeatDecreaseBoundary({
  request:{
   organizationId:req.organization_id,quoteId:req.quote_id,
   quoteRevision:req.quote_revision,requestId:req.request_id,
   subscriptionId:req.stripe_subscription_id,priceId:req.stripe_price_id,
   paidAnnualInvoiceId:signedTerm?.stripe_invoice_id??'',
   currentSeats:req.old_seats,requestedSeats:req.requested_seats,
   paidThroughEpochMs:Date.parse(req.current_paid_through),
   consentedBy:req.consent_by,
   reviewedBy:decision?.owner_id??null,
   reviewStatus:decision?.review_kind==='approve_for_qa_review'?
    'approved_for_qa_review':decision?.review_kind==='reject'?
    'rejected':'submitted',
   customerConsentRecorded:isUuid(req.consent_by),
   annualTermInvoiceVerified:!!signedTerm&&
    signedTerm.quote_revision===req.quote_revision&&
    signedTerm.stripe_subscription_id===req.stripe_subscription_id&&
    /^in_[A-Za-z0-9]+$/.test(signedTerm.stripe_invoice_id)
  },
  provider,nowEpochMs:Date.now()
 });
}
