/**
 * Enterprise Modular — seat lifecycle model (pure, QA and UI).
 *
 * 1. Status of each sequential increase request as shown to the company
 *    manager and to Dirección Garciloga.
 * 2. Annual contract continuity across several increases, renewal,
 *    decrease and cancellation. Decreases NEVER refund and NEVER remove
 *    access before the paid annual term ends.
 *
 * Nothing here charges, grants licenses or talks to Stripe/Supabase.
 */
import {ENTERPRISE_MIN_SEATS,ENTERPRISE_FULL_CAP_CENTS} from './enterprise-modular-pricing-proposal.ts';

export type QaV2RequestStatus=
 'enviada'|'pendiente_revision'|'aprobada'|'rechazada'|'en_conciliacion'|'pagada';
export const QA_V2_STATUS_LABELS:Record<QaV2RequestStatus,string>={
 enviada:'Enviada',
 pendiente_revision:'Pendiente de revisión',
 aprobada:'Aprobada · pendiente de cobro TEST',
 rechazada:'Rechazada',
 en_conciliacion:'En conciliación',
 pagada:'Pagada (comprobante firmado)'
};

export type QaV2RequestFacts={
 requestId:string;submittedAt:string;
 review:null|{kind:'approve_for_qa_review'|'reject';reviewedAt:string};
 reservation:null|{reservedAt:string};
 receipt:null|{invoiceId:string;recordedAt:string};
};
/** Monotonic: once a signed receipt exists the request is `pagada`. */
export function qaV2RequestStatus(f:QaV2RequestFacts,nowEpochMs:number):QaV2RequestStatus{
 if(f.receipt)return 'pagada';
 if(f.review?.kind==='reject')return 'rechazada';
 if(f.reservation)return 'en_conciliacion';
 if(f.review?.kind==='approve_for_qa_review')return 'aprobada';
 const age=nowEpochMs-Date.parse(f.submittedAt);
 return Number.isFinite(age)&&age<60000?'enviada':'pendiente_revision';
}

/** Only one open (not paid, not rejected) request per subscription. */
export function qaV2HasOpenRequest(statuses:readonly QaV2RequestStatus[]):boolean{
 return statuses.some(s=>s!=='pagada'&&s!=='rechazada');
}

export type QaV2Inconsistency=
 'RECEIPT_WITHOUT_RESERVATION'|'RESERVATION_WITHOUT_APPROVAL'|
 'APPROVAL_AFTER_RESERVATION'|'STALE_RECONCILIATION'|'REJECTED_BUT_RESERVED';
/** Alerts for Dirección: data that must be reconciled by a human. */
export function qaV2Inconsistencies(f:QaV2RequestFacts,nowEpochMs:number):QaV2Inconsistency[]{
 const out:QaV2Inconsistency[]=[];
 if(f.receipt&&!f.reservation)out.push('RECEIPT_WITHOUT_RESERVATION');
 if(f.reservation&&!f.review)out.push('RESERVATION_WITHOUT_APPROVAL');
 if(f.reservation&&f.review?.kind==='reject')out.push('REJECTED_BUT_RESERVED');
 if(f.reservation&&f.review&&Date.parse(f.review.reviewedAt)>Date.parse(f.reservation.reservedAt))
  out.push('APPROVAL_AFTER_RESERVATION');
 if(f.reservation&&!f.receipt&&nowEpochMs-Date.parse(f.reservation.reservedAt)>86400000)
  out.push('STALE_RECONCILIATION');
 return out;
}

/** Remaining fraction of the paid annual term, for the estimate shown. */
export function qaRemainingTerm(paidThroughEpochMs:number,termStartEpochMs:number,nowEpochMs:number){
 const total=paidThroughEpochMs-termStartEpochMs;
 if(!(total>0))throw Error('QA_TERM_INVALID');
 const left=Math.max(0,Math.min(total,paidThroughEpochMs-nowEpochMs));
 return {days:Math.ceil(left/86400000),fraction:left/total};
}
/**
 * Indicative prorated amount (MXN cents) for added seats. The authoritative
 * figure is always Stripe's fresh invoice preview at execution time.
 */
export function qaEstimatedIncreaseCents(args:{
 addedSeats:number;monthlySeatCents:number;remainingFraction:number;
}):number{
 const {addedSeats,monthlySeatCents,remainingFraction}=args;
 if(!Number.isSafeInteger(addedSeats)||addedSeats<1||
    !Number.isSafeInteger(monthlySeatCents)||monthlySeatCents<1||
    monthlySeatCents>ENTERPRISE_FULL_CAP_CENTS||
    !(remainingFraction>=0&&remainingFraction<=1))
  throw Error('QA_ESTIMATE_INVALID');
 return Math.round(addedSeats*monthlySeatCents*12*remainingFraction);
}

// ---------------------------------------------------------------------------
// Annual contract continuity (Frente D)
// ---------------------------------------------------------------------------
export type QaContractState={
 year:number;paidSeats:number;termEndsAt:number;
 pendingRenewalSeats:number|null;cancelAtPeriodEnd:boolean;
 signedInvoices:readonly string[];sequence:number;
 accessSeats:number;paymentState:'ok'|'pending'|'failed';
};
export type QaContractEvent=
 |{kind:'increase_paid';invoiceId:string;newSeats:number;at:number;approvedByOwner:boolean}
 |{kind:'increase_payment_failed';at:number}
 |{kind:'increase_payment_pending';at:number}
 |{kind:'decrease_requested';seats:number;at:number;approvedByOwner:boolean}
 |{kind:'cancel_at_period_end';at:number;approvedByOwner:boolean}
 |{kind:'renewal_paid';invoiceId:string;at:number;seats:number;ownerRenewalApproval:boolean};
const YEAR=365*86400000;

export function qaInitialContract(seats:number,invoiceId:string,startAt:number):QaContractState{
 if(!Number.isSafeInteger(seats)||seats<ENTERPRISE_MIN_SEATS)
  throw Error('QA_CONTRACT_MINIMUM_SEATS');
 return {year:1,paidSeats:seats,termEndsAt:startAt+YEAR,pendingRenewalSeats:null,
  cancelAtPeriodEnd:false,signedInvoices:[invoiceId],sequence:0,
  accessSeats:seats,paymentState:'ok'};
}
/**
 * Applies one event. Throws on any event that would violate the policy:
 * duplicate invoices are idempotent no-ops; unpaid increases never grant
 * seats; decreases are scheduled for renewal without refund.
 */
export function qaApplyContractEvent(s:QaContractState,e:QaContractEvent):QaContractState{
 const inTerm=e.at<s.termEndsAt;
 switch(e.kind){
 case 'increase_paid':{
  if(s.signedInvoices.includes(e.invoiceId))return s; // replay
  if(!e.approvedByOwner)throw Error('QA_CONTRACT_OWNER_APPROVAL_REQUIRED');
  if(!inTerm)throw Error('QA_CONTRACT_TERM_EXPIRED');
  if(s.cancelAtPeriodEnd)throw Error('QA_CONTRACT_CANCELLATION_SCHEDULED');
  if(!(e.newSeats>s.paidSeats))throw Error('QA_CONTRACT_NOT_AN_INCREASE');
  return {...s,paidSeats:e.newSeats,accessSeats:e.newSeats,
   sequence:s.sequence+1,signedInvoices:[...s.signedInvoices,e.invoiceId],
   paymentState:'ok',
   // An increase during the term overrides a lower scheduled renewal.
   pendingRenewalSeats:s.pendingRenewalSeats!==null&&s.pendingRenewalSeats<e.newSeats?
    null:s.pendingRenewalSeats};
 }
 case 'increase_payment_failed':return {...s,paymentState:'failed'};
 case 'increase_payment_pending':return {...s,paymentState:'pending'};
 case 'decrease_requested':{
  if(!e.approvedByOwner)throw Error('QA_CONTRACT_OWNER_APPROVAL_REQUIRED');
  if(!inTerm)throw Error('QA_CONTRACT_TERM_EXPIRED');
  if(!Number.isSafeInteger(e.seats)||e.seats<ENTERPRISE_MIN_SEATS||e.seats>=s.paidSeats)
   throw Error('QA_CONTRACT_DECREASE_INVALID');
  // No refund, no early access removal: effective at the next renewal.
  return {...s,pendingRenewalSeats:e.seats};
 }
 case 'cancel_at_period_end':
  if(!e.approvedByOwner)throw Error('QA_CONTRACT_OWNER_APPROVAL_REQUIRED');
  return {...s,cancelAtPeriodEnd:true};
 case 'renewal_paid':{
  if(s.signedInvoices.includes(e.invoiceId))return s;
  if(s.cancelAtPeriodEnd)throw Error('QA_CONTRACT_CANCELLED_NO_RENEWAL');
  if(!e.ownerRenewalApproval)throw Error('QA_CONTRACT_RENEWAL_APPROVAL_REQUIRED');
  if(e.at<s.termEndsAt-30*86400000)throw Error('QA_CONTRACT_RENEWAL_TOO_EARLY');
  const expected=s.pendingRenewalSeats??s.paidSeats;
  if(e.seats!==expected)throw Error('QA_CONTRACT_RENEWAL_SEATS_MISMATCH');
  return {year:s.year+1,paidSeats:expected,accessSeats:expected,
   termEndsAt:s.termEndsAt+YEAR,pendingRenewalSeats:null,cancelAtPeriodEnd:false,
   signedInvoices:[...s.signedInvoices,e.invoiceId],sequence:0,paymentState:'ok'};
 }
 }
}
/** Seats that keep access at a point in time (no early revocation). */
export function qaAccessSeatsAt(s:QaContractState,at:number):number{
 if(at<s.termEndsAt)return s.accessSeats;
 return s.cancelAtPeriodEnd?0:s.accessSeats; // grace handled by renewal flow
}
