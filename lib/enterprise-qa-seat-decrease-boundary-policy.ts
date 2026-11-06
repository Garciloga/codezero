/**
 * QA-only review of an annual seat DECREASE, never its execution.
 *
 * A decrease is not an instant refund or revocation. It is eligible only
 * for a new owner/customer confirmation at the annual boundary. The
 * original paid contract and employee access stay unchanged until a
 * separately authorized workflow, not implemented here, completes.
 */
export type QaSeatDecreaseRequest={
 organizationId:string;quoteId:string;quoteRevision:number;
 requestId:string;subscriptionId:string;priceId:string;paidAnnualInvoiceId:string;
 currentSeats:number;requestedSeats:number;paidThroughEpochMs:number;
 consentedBy:string;reviewedBy:string|null;
 reviewStatus:'submitted'|'approved_for_qa_review'|'rejected';
 customerConsentRecorded:boolean;
 annualTermInvoiceVerified:boolean;
};
export type QaSeatDecreaseProvider={
 organizationId:string|null;quoteId:string|null;quoteRevision:number|null;
 subscriptionId:string;priceId:string;livemode:boolean;
 subscriptionType:string|null;
 status:string;pendingUpdate:boolean;cancelAtPeriodEnd:boolean;
 billingInterval:string;currency:string;seats:number;
 currentPeriodEndEpochMs:number;
};
export type QaSeatDecreaseReview={
 state:'awaiting_owner_approval'|'eligible_for_future_boundary_review'|
  'renewal_boundary_requires_fresh_approval'|'conflicting_evidence';
 blockers:readonly string[];
 originalSeats:number;requestedSeats:number;
 candidateEffectiveAtEpochMs:number|null;
 allowedImmediateRefund:false;
 canAutoModifyStripe:false;canRevokeCurrentSeats:false;
 changesLegacyContract:false;grantsEntitlements:false;liveCharge:false;
};
const uuid=(s:string)=>/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(s);
const provider=(s:string,p:string)=>new RegExp('^'+p+'[A-Za-z0-9]+$').test(s);
const timestamp=(v:number)=>Number.isSafeInteger(v)&&v>0&&v<8640000000000000;

export function reviewQaSeatDecreaseBoundary(args:{
 request:QaSeatDecreaseRequest;provider:QaSeatDecreaseProvider;
 nowEpochMs:number;
}):QaSeatDecreaseReview{
 const r=args.request,p=args.provider;
 if(!uuid(r.organizationId)||!uuid(r.quoteId)||!uuid(r.requestId)||
    !uuid(r.consentedBy)||
    !Number.isSafeInteger(r.quoteRevision)||r.quoteRevision<1||
    !provider(r.subscriptionId,'sub_')||!provider(r.priceId,'price_')||
    !provider(r.paidAnnualInvoiceId,'in_')||
    !Number.isSafeInteger(r.currentSeats)||r.currentSeats<6||
    r.currentSeats>100000||
    !Number.isSafeInteger(r.requestedSeats)||r.requestedSeats<5||
    r.requestedSeats>=r.currentSeats||!timestamp(r.paidThroughEpochMs)||
    !timestamp(args.nowEpochMs)||
    !['submitted','approved_for_qa_review','rejected'].includes(r.reviewStatus))
  throw Error('QA_SEAT_DECREASE_REQUEST_INVALID');
 const blockers:string[]=[];
 if(!r.customerConsentRecorded)
  blockers.push('QA_SEAT_DECREASE_CUSTOMER_CONSENT_REQUIRED');
 if(!r.annualTermInvoiceVerified)
  blockers.push('QA_SEAT_DECREASE_PAID_ANNUAL_INVOICE_REQUIRED');
 if(r.reviewStatus!=='approved_for_qa_review'||
    !r.reviewedBy||!uuid(r.reviewedBy)||
    r.consentedBy===r.reviewedBy)
  blockers.push('QA_SEAT_DECREASE_OWNER_APPROVAL_REQUIRED');
 if(p.subscriptionId!==r.subscriptionId||
    p.organizationId!==r.organizationId||p.quoteId!==r.quoteId||
    p.quoteRevision!==r.quoteRevision)
  blockers.push('QA_SEAT_DECREASE_TENANT_OR_QUOTE_MISMATCH');
 if(p.livemode!==false||p.status!=='active'||p.pendingUpdate||
    p.subscriptionType!=='enterprise_modular_test'||
    p.cancelAtPeriodEnd)
  blockers.push('QA_SEAT_DECREASE_PROVIDER_NOT_STABLE');
 if(p.priceId!==r.priceId||p.billingInterval!=='year'||p.currency!=='mxn'||
    p.seats!==r.currentSeats)
  blockers.push('QA_SEAT_DECREASE_ANNUAL_PRICE_OR_SEATS_CHANGED');
 if(!timestamp(p.currentPeriodEndEpochMs)||
    p.currentPeriodEndEpochMs!==r.paidThroughEpochMs)
  blockers.push('QA_SEAT_DECREASE_PAID_TERM_NOT_CURRENT');
 const result=(state:QaSeatDecreaseReview['state']):QaSeatDecreaseReview=>({
  state,blockers,originalSeats:r.currentSeats,requestedSeats:r.requestedSeats,
  candidateEffectiveAtEpochMs:!blockers.length?r.paidThroughEpochMs:null,
  allowedImmediateRefund:false,canAutoModifyStripe:false,
  canRevokeCurrentSeats:false,changesLegacyContract:false,
  grantsEntitlements:false,liveCharge:false
 });
 if(blockers.some(x=>x!=='QA_SEAT_DECREASE_OWNER_APPROVAL_REQUIRED'))
  return result('conflicting_evidence');
 if(blockers.length)return result('awaiting_owner_approval');
 if(args.nowEpochMs<r.paidThroughEpochMs)
  return result('eligible_for_future_boundary_review');
 // The consent and old provider snapshot are now stale. New manager +
 // founder permission and a fresh invoice preview are needed at renewal.
 blockers.push('QA_SEAT_DECREASE_FRESH_RENEWAL_APPROVAL_REQUIRED');
 return result('renewal_boundary_requires_fresh_approval');
}
