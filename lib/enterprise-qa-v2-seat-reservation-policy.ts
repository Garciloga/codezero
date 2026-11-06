/**
 * Defensive eligibility policy for the NEXT sequential Stripe TEST seat
 * increase. This review cannot create a charge or invoke a DB reservation.
 * The v1 one-shot invariant is intentionally retained.
 */
export type QaV2SignedPredecessor={
  organizationId:string;quoteId:string;quoteRevision:number;
  subscriptionId:string;priceId:string;checkoutSessionId:string;
  annualInvoiceId:string;invoiceId:string;requestId:string;
  sequence:number;seats:number;paidThrough:string;paidAt:string;
  evidenceKind:'seat_increase_paid_test'|'seat_increase_v2_paid_test';
  livemode:false;
};
export type QaV2SeatRequest={
  requestId:string;organizationId:string;quoteId:string;
  quoteRevision:number;subscriptionId:string;priceId:string;
  checkoutSessionId:string;sequence:number;oldSeats:number;
  newSeats:number;annualInvoiceId:string;predecessorInvoiceId:string;
  paidThrough:string;approvedMaximumCents:number;
  reviewedAt:string;consentedBy:string;ownerId:string;
  ownerReview:'approve_for_qa_review'|'reject'|'missing';
};
export type QaV2ProviderSnapshot={
  subscriptionId:string;organizationId:string|null;quoteId:string|null;
  quoteRevision:number|null;priceId:string;checkoutSessionId:string;
  seats:number;paidThrough:string;status:string;
  interval:string;currency:string;livemode:boolean;
  pendingUpdate:boolean;cancelAtPeriodEnd:boolean;
  subscriptionType:string|null;
};
export type QaV2ReservationAssessment={
  state:'eligible_for_qa_reservation_review'|'blocked'|'evidence_incomplete';
  blockers:readonly string[];nextSequence:number;
  previousSeats:number;requestedSeats:number;
  canCallStripe:false;canGrantEntitlements:false;
  canReserveAutomatically:false;canBillLive:false;
};
const uuid=(s:string)=>/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(s);
const sid=(s:string,prefix:string)=>new RegExp('^'+prefix+'[A-Za-z0-9]+$').test(s);
const time=(s:string)=>typeof s==='string'&&Number.isFinite(Date.parse(s))&&Date.parse(s)>0;
const safe=(n:number)=>Number.isSafeInteger(n)&&n>0;
/**
 * This models a fresh, separately approved request AFTER an immutable
 * invoice.paid receipt. Provider GET and signed ledger checks are still
 * required in the server's transactional gate, not implied by the caller.
 */
export function assessEnterpriseQaV2SeatReservation(input:{
  request:QaV2SeatRequest; predecessor:QaV2SignedPredecessor|null;
  provider:QaV2ProviderSnapshot|null; existingUnsettledReservation:boolean;
  latestSignedSequence:number|null; inventoryComplete:boolean;
  nowEpochMs:number;quoteApproved:boolean;
}):QaV2ReservationAssessment{
  const {request:r,predecessor:p,provider:s}=input;
  if(!uuid(r.organizationId)||!uuid(r.quoteId)||!uuid(r.requestId)||
     !uuid(r.consentedBy)||!uuid(r.ownerId)||r.consentedBy===r.ownerId||
     !safe(r.quoteRevision)||!sid(r.subscriptionId,'sub_')||
     !sid(r.priceId,'price_')||!sid(r.checkoutSessionId,'cs_test_')||
     !sid(r.annualInvoiceId,'in_')||!sid(r.predecessorInvoiceId,'in_')||
     !safe(r.sequence)||r.sequence<2||r.sequence>100||
     !safe(r.oldSeats)||r.oldSeats<6||r.oldSeats>100000||
     !safe(r.newSeats)||r.newSeats<=r.oldSeats||r.newSeats>100000||
     !safe(r.approvedMaximumCents)||!time(r.paidThrough)||
     !time(r.reviewedAt)||!safe(input.nowEpochMs))
    throw Error('QA_V2_RESERVATION_SCOPE_INVALID');
  const blockers:string[]=[];
  if(!input.inventoryComplete||!p||!s||input.latestSignedSequence===null)
    blockers.push('QA_V2_SIGNED_EVIDENCE_INCOMPLETE');
  if(!input.quoteApproved)blockers.push('QA_V2_QUOTE_NOT_APPROVED');
  if(input.existingUnsettledReservation)
    blockers.push('QA_V2_PRIOR_RESERVATION_UNSETTLED');
  if(r.ownerReview!=='approve_for_qa_review'||
     Date.parse(r.reviewedAt)>input.nowEpochMs+300000||
     input.nowEpochMs-Date.parse(r.reviewedAt)>15*86400000)
    blockers.push('QA_V2_FRESH_SEPARATE_OWNER_REVIEW_REQUIRED');
  if(p){
    if(p.organizationId!==r.organizationId||p.quoteId!==r.quoteId||
       p.quoteRevision!==r.quoteRevision||p.subscriptionId!==r.subscriptionId||
       p.priceId!==r.priceId||p.checkoutSessionId!==r.checkoutSessionId||
       p.annualInvoiceId!==r.annualInvoiceId||
       p.invoiceId!==r.predecessorInvoiceId||p.sequence!==r.sequence-1||
       p.seats!==r.oldSeats||Date.parse(p.paidThrough)!==Date.parse(r.paidThrough)||
       !time(p.paidAt)||Date.parse(p.paidAt)>input.nowEpochMs||
       p.livemode!==false||
       (p.sequence===1&&p.evidenceKind!=='seat_increase_paid_test')||
       (p.sequence>=2&&p.evidenceKind!=='seat_increase_v2_paid_test'))
      blockers.push('QA_V2_PREDECESSOR_SCOPE_MISMATCH');
  }
  if(input.latestSignedSequence!==null&&
     input.latestSignedSequence!==r.sequence-1)
    blockers.push('QA_V2_SEQUENCE_NOT_CURRENT');
  if(s){
    if(s.subscriptionId!==r.subscriptionId||s.organizationId!==r.organizationId||
       s.quoteId!==r.quoteId||s.quoteRevision!==r.quoteRevision||
       s.priceId!==r.priceId||s.checkoutSessionId!==r.checkoutSessionId||
       s.seats!==r.oldSeats||
       Date.parse(s.paidThrough)!==Date.parse(r.paidThrough))
      blockers.push('QA_V2_PROVIDER_SCOPE_MISMATCH');
    if(s.livemode!==false||s.status!=='active'||s.pendingUpdate||
       s.cancelAtPeriodEnd||s.currency!=='mxn'||s.interval!=='year'||
       s.subscriptionType!=='enterprise_modular_test')
      blockers.push('QA_V2_PROVIDER_NOT_ELIGIBLE');
  }
  if(Date.parse(r.paidThrough)<=input.nowEpochMs)
    blockers.push('QA_V2_ANNUAL_TERM_EXPIRED');
  const incomplete=blockers.includes('QA_V2_SIGNED_EVIDENCE_INCOMPLETE');
  return {
    state:incomplete?'evidence_incomplete':
      blockers.length?'blocked':'eligible_for_qa_reservation_review',
    blockers,nextSequence:r.sequence,
    previousSeats:r.oldSeats,requestedSeats:r.newSeats,
    canCallStripe:false,canGrantEntitlements:false,
    canReserveAutomatically:false,canBillLive:false
  };
}
