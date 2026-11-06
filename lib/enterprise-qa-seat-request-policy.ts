/**
 * QA-only immutable seat-change application-review policy.
 *
 * 'approved_for_qa_review' is a human commercial acknowledgement, not an
 * instruction to charge Stripe or update any organization entitlements.
 */
export type SeatChangeRequestKind='increase'|'decrease';
export type SeatChangeDecisionKind='approve_for_qa_review'|'reject';
export type SeatChangeRequestSummary={
 organizationId:string;
 quoteId:string;
 quoteRevision:number;
 subscriptionId:string;
 priceId:string;
 currentSeats:number;
 requestedSeats:number;
 currentPaidThroughEpochMs:number;
 providerEstimateCents:number|null;
 kind:SeatChangeRequestKind;
 consentedBy:string;
};
export type SeatChangeReviewEvidence={
 actorId:string;
 isVerifiedPlatformOwner:boolean;
 reason:string|null;
 decision:SeatChangeDecisionKind;
};
export type SeatChangeDecisionSnapshot={
 status:'approved_for_qa_review'|'rejected';
 reason:string|null;
 needsPaidAmendmentConfirmation:boolean;
 canApply:false;
 chargesCustomer:false;
 grantsEntitlements:false;
 changesLegacyContract:false;
};
const id=(s:string)=>/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(s);
const providerId=(s:string,prefix:string)=>new RegExp('^'+prefix+'[A-Za-z0-9]+$').test(s);

export function requireEnterpriseQaSeatRequest(args:{
 request:SeatChangeRequestSummary;nowEpochMs:number;paidPeriodVerified:boolean;
 customerConsentConfirmed:boolean;
}):SeatChangeRequestSummary{
 const s=args.request;
 if(!Number.isSafeInteger(args.nowEpochMs)||args.nowEpochMs<=0||
    !id(s.organizationId)||!id(s.quoteId)||!id(s.consentedBy)||
    !Number.isSafeInteger(s.quoteRevision)||s.quoteRevision<1||
    !providerId(s.subscriptionId,'sub_')||!providerId(s.priceId,'price_')||
    !Number.isSafeInteger(s.currentSeats)||s.currentSeats<5||s.currentSeats>100000||
    !Number.isSafeInteger(s.requestedSeats)||s.requestedSeats<5||s.requestedSeats>100000||
    !Number.isSafeInteger(s.currentPaidThroughEpochMs)||
    s.currentPaidThroughEpochMs<=args.nowEpochMs)
  throw Error('SEAT_CHANGE_REQUEST_INVALID');
 const kind=s.requestedSeats>s.currentSeats?'increase':
  s.requestedSeats<s.currentSeats?'decrease':null;
 if(!kind||s.kind!==kind)throw Error('SEAT_CHANGE_REQUEST_KIND_MISMATCH');
 if(!args.customerConsentConfirmed)
  throw Error('SEAT_CHANGE_REQUEST_CUSTOMER_CONSENT_REQUIRED');
 if(!args.paidPeriodVerified)
  throw Error('SEAT_CHANGE_REQUEST_VERIFIED_PAID_PERIOD_REQUIRED');
 if(kind==='increase'&&(
   s.providerEstimateCents===null||
   !Number.isSafeInteger(s.providerEstimateCents)||s.providerEstimateCents<0))
  throw Error('SEAT_CHANGE_REQUEST_PROVIDER_QUOTE_REQUIRED');
 if(kind==='decrease'&&s.providerEstimateCents!==null)
  throw Error('SEAT_CHANGE_REQUEST_UNEXPECTED_PRORATION');
 return {...s};
}

export function reviewEnterpriseQaSeatRequest(args:{
 request:SeatChangeRequestSummary;
 reviewer:SeatChangeReviewEvidence;
}):SeatChangeDecisionSnapshot{
 const {request,reviewer}=args;
 if(!id(reviewer.actorId)||!reviewer.isVerifiedPlatformOwner||
    reviewer.actorId===request.consentedBy)
  throw Error('SEAT_CHANGE_REVIEW_OWNER_REQUIRED');
 if(reviewer.decision!=='approve_for_qa_review'&&reviewer.decision!=='reject')
  throw Error('SEAT_CHANGE_REVIEW_INVALID_ACTION');
 const reason=reviewer.reason?.trim()??null;
 if(reviewer.decision==='reject'&&
    (!reason||reason.length<10||reason.length>500||/[\u0000-\u001f]/.test(reason)))
  throw Error('SEAT_CHANGE_REVIEW_REJECTION_REASON_REQUIRED');
 if(reviewer.decision==='approve_for_qa_review'&&reason!==null)
  throw Error('SEAT_CHANGE_REVIEW_UNEXPECTED_REASON');
 return {
  status:reviewer.decision==='reject'?'rejected':'approved_for_qa_review',
  reason,
  needsPaidAmendmentConfirmation:request.kind==='increase',
  canApply:false,chargesCustomer:false,grantsEntitlements:false,
  changesLegacyContract:false
 };
}
