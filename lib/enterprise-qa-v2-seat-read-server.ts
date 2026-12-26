import 'server-only';
import {createAdminSupabase} from './admin';
import {isUuid} from './workspace-sandbox';
import {requireCustomerQuoteManager} from './enterprise-quote-customer-server';
import {reviewOwnerDetail} from './enterprise-quote-owner-review-server';
import {enterpriseQaV2SeatRequestEnabled} from './enterprise-qa-v2-seat-actions-server';
import {
 qaV2RequestStatus,qaV2Inconsistencies,qaV2HasOpenRequest,
 type QaV2RequestStatus,type QaV2Inconsistency
} from './enterprise-qa-v2-seat-lifecycle.ts';

/**
 * Read-only v2 seat ledger for one company (manager view) or one quote
 * (Dirección view). Every query is filtered by the verified organization.
 * Never returns customer IDs, payment methods or other companies' rows.
 */
export type QaV2LedgerItem={
 requestId:string;quoteId:string;sequence:number;oldSeats:number;newSeats:number;
 approvedMaximumCents:number;paidThrough:string;submittedAt:string;
 consentBy:string;status:QaV2RequestStatus;
 review:null|{kind:'approve_for_qa_review'|'reject';reviewedAt:string;reason:string|null};
 reservation:null|{reservedAt:string;expectedCents:number};
 receipt:null|{invoiceId:string;eventId:string;paidCents:number;paidAt:string;recordedAt:string};
 alerts:QaV2Inconsistency[];
};
export type QaV2Ledger={items:QaV2LedgerItem[];hasOpenRequest:boolean;truncated:boolean};

async function readLedger(organizationId:string,quoteId?:string):Promise<QaV2Ledger>{
 const admin=createAdminSupabase();
 let q=admin.from('enterprise_modular_qa_seat_v2_requests')
  .select('request_id,organization_id,quote_id,sequence_no,old_seats,requested_seats,approved_maximum_cents,paid_through,submitted_at,consent_by')
  .eq('organization_id',organizationId);
 if(quoteId)q=q.eq('quote_id',quoteId);
 const {data:reqs,error}=await q.order('submitted_at',{ascending:false}).limit(51);
 if(error)throw Error('QA_V2_LEDGER_UNAVAILABLE');
 const rows=(reqs??[]).slice(0,50).filter(r=>r.organization_id===organizationId);
 const ids=rows.map(r=>r.request_id);
 const none=Promise.resolve({data:[] as never[],error:null});
 const [rev,res,rec]=await Promise.all(ids.length?[
  admin.from('enterprise_modular_qa_seat_v2_reviews')
   .select('request_id,organization_id,review_kind,reviewed_at,rejection_reason')
   .eq('organization_id',organizationId).in('request_id',ids),
  admin.from('enterprise_modular_qa_seat_v2_reservations')
   .select('request_id,organization_id,reserved_at,expected_provider_cents')
   .eq('organization_id',organizationId).in('request_id',ids),
  admin.from('enterprise_modular_qa_seat_v2_receipts')
   .select('request_id,organization_id,stripe_invoice_id,stripe_event_id,amount_paid_cents,invoice_paid_at,recorded_at')
   .eq('organization_id',organizationId).in('request_id',ids)
 ] as const:[none,none,none] as const);
 if(rev.error||res.error||rec.error)throw Error('QA_V2_LEDGER_UNAVAILABLE');
 const by=<T extends {request_id:string;organization_id:string}>(xs:T[]|null)=>
  new Map((xs??[]).filter(x=>x.organization_id===organizationId).map(x=>[x.request_id,x]));
 const reviews=by(rev.data),reservations=by(res.data),receipts=by(rec.data);
 const now=Date.now();
 const items=rows.map(r=>{
  const v=reviews.get(r.request_id),s=reservations.get(r.request_id),p=receipts.get(r.request_id);
  const facts={requestId:r.request_id,submittedAt:r.submitted_at,
   review:v?{kind:v.review_kind as 'approve_for_qa_review'|'reject',reviewedAt:v.reviewed_at}:null,
   reservation:s?{reservedAt:s.reserved_at}:null,
   receipt:p?{invoiceId:p.stripe_invoice_id,recordedAt:p.recorded_at}:null};
  return {
   requestId:r.request_id,quoteId:r.quote_id,sequence:r.sequence_no,
   oldSeats:r.old_seats,newSeats:r.requested_seats,
   approvedMaximumCents:Number(r.approved_maximum_cents),paidThrough:r.paid_through,
   submittedAt:r.submitted_at,consentBy:r.consent_by,
   status:qaV2RequestStatus(facts,now),
   review:v?{kind:facts.review!.kind,reviewedAt:v.reviewed_at,reason:v.rejection_reason??null}:null,
   reservation:s?{reservedAt:s.reserved_at,expectedCents:Number(s.expected_provider_cents)}:null,
   receipt:p?{invoiceId:p.stripe_invoice_id,eventId:p.stripe_event_id,
    paidCents:Number(p.amount_paid_cents),paidAt:p.invoice_paid_at,recordedAt:p.recorded_at}:null,
   alerts:qaV2Inconsistencies(facts,now)
  } satisfies QaV2LedgerItem;
 });
 return {items,hasOpenRequest:qaV2HasOpenRequest(items.map(i=>i.status)),
  truncated:(reqs?.length??0)>50};
}

/** Company manager: only their own verified organization. */
export async function readCompanyQaV2SeatLedger(organizationId:string):Promise<QaV2Ledger>{
 if(!enterpriseQaV2SeatRequestEnabled())throw Error('QA_V2_LEDGER_DISABLED');
 await requireCustomerQuoteManager(organizationId);
 return readLedger(organizationId);
}
/** Dirección: platform owner, scoped to one reviewed quote. */
export async function readOwnerQaV2SeatLedger(quoteId:string):Promise<QaV2Ledger&{organizationId:string}>{
 if(!enterpriseQaV2SeatRequestEnabled())throw Error('QA_V2_LEDGER_DISABLED');
 if(!isUuid(quoteId))throw Error('INVALID_QUOTE_ID');
 const detail=await reviewOwnerDetail(quoteId);
 if(!detail)throw Error('REVIEW_FORBIDDEN');
 const ledger=await readLedger(detail.quote.organizationId,quoteId);
 return {...ledger,organizationId:detail.quote.organizationId};
}
