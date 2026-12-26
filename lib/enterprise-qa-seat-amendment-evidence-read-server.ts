import 'server-only';
import {createAdminSupabase} from './admin';
import {enterpriseQaSeatOwnerDecisionsEnabled} from './enterprise-qa-seat-request-server';
import {reviewOwnerDetail} from './enterprise-quote-owner-review-server';
import {isUuid} from './workspace-sandbox';

/** Read-only QA invoice evidence. It cannot certify real billing or access. */
export function enterpriseQaSeatAmendmentEvidenceReadEnabled(
 env:Record<string,string|undefined>=process.env
):boolean{
 return enterpriseQaSeatOwnerDecisionsEnabled(env)&&
  env.GARCILOGA_ENTERPRISE_QA_SEAT_AMENDMENT_INVOICES_SCHEMA_VERIFIED==='1'&&
  env.GARCILOGA_ENTERPRISE_QA_SEAT_AMENDMENT_EVIDENCE_READ==='1';
}
export type OwnerQaSeatAmendmentEvidence={
 requestId:string;organizationId:string;quoteId:string;quoteRevision:number;
 invoiceId:string;annualInvoiceId:string;eventId:string;subscriptionId:string;
 oldSeats:number;requestedSeats:number;
 amountDueCents:number;amountPaidCents:number;subtotalCents:number;taxCents:number;
 recordedAt:string;eventCreatedAt:string;paidAt:string;
 grantsEntitlements:false;chargesLive:false;
};
export async function readEnterpriseQaSeatAmendmentEvidence(args:{
 requestId:string;organizationId:string;quoteId:string;
}):Promise<OwnerQaSeatAmendmentEvidence|null>{
 if(!enterpriseQaSeatAmendmentEvidenceReadEnabled())return null;
 if(!isUuid(args.requestId)||!isUuid(args.organizationId)||!isUuid(args.quoteId))
  throw Error('QA_SEAT_AMENDMENT_INVALID_IDENTIFIERS');
 const quote=await reviewOwnerDetail(args.quoteId);
 if(!quote||quote.quote.organizationId!==args.organizationId)
  throw Error('QA_SEAT_AMENDMENT_EVIDENCE_FORBIDDEN');
 const {data,error}=await createAdminSupabase()
  .from('enterprise_modular_qa_seat_amendment_invoices')
  .select('request_id,organization_id,quote_id,quote_revision,stripe_invoice_id,annual_invoice_id,stripe_event_id,stripe_subscription_id,original_seats,requested_seats,amount_due_cents,amount_paid_cents,subtotal_cents,tax_cents,recorded_at,event_created_at,invoice_paid_at,stripe_livemode,evidence_kind')
  .eq('request_id',args.requestId).eq('organization_id',args.organizationId)
  .eq('quote_id',args.quoteId).maybeSingle();
 if(error)throw Error('QA_SEAT_AMENDMENT_EVIDENCE_READ_FAILED');
 if(!data)return null;
 return normalizeQaSeatInvoiceEvidence(data,args);
}
function normalizeQaSeatInvoiceEvidence(
 data:Record<string,any>,
 args:{requestId:string;organizationId:string;quoteId:string}
):OwnerQaSeatAmendmentEvidence{
 if(data.organization_id!==args.organizationId||data.request_id!==args.requestId||
    data.quote_id!==args.quoteId||data.stripe_livemode!==false||
    data.evidence_kind!=='seat_increase_paid_test'||
    !Number.isSafeInteger(data.quote_revision)||data.quote_revision<1||
    !Number.isSafeInteger(data.original_seats)||data.original_seats<5||
    !Number.isSafeInteger(data.requested_seats)||data.requested_seats<=data.original_seats||
    data.requested_seats>100000||
    !/^in_[A-Za-z0-9]+$/.test(data.stripe_invoice_id)||
    !/^in_[A-Za-z0-9]+$/.test(data.annual_invoice_id)||
    data.stripe_invoice_id===data.annual_invoice_id||
    !/^evt_[A-Za-z0-9]+$/.test(data.stripe_event_id)||
    !/^sub_[A-Za-z0-9]+$/.test(data.stripe_subscription_id))
  throw Error('QA_SEAT_AMENDMENT_EVIDENCE_CORRUPT');
 const amountDue=Number(data.amount_due_cents);
 const amountPaid=Number(data.amount_paid_cents);
 const subtotal=Number(data.subtotal_cents);
 const tax=Number(data.tax_cents);
 if(!Number.isSafeInteger(amountDue)||amountDue<=0||
    !Number.isSafeInteger(amountPaid)||amountPaid!==amountDue||
    !Number.isSafeInteger(subtotal)||subtotal<0||
    !Number.isSafeInteger(tax)||tax<0||tax>amountPaid||
    subtotal+tax!==amountDue)
  throw Error('QA_SEAT_AMENDMENT_EVIDENCE_AMOUNT_INVALID');
 for(const value of [data.recorded_at,data.event_created_at,data.invoice_paid_at]){
  if(typeof value!=='string'||!Number.isFinite(Date.parse(value)))
   throw Error('QA_SEAT_AMENDMENT_EVIDENCE_DATE_INVALID');
 }
 return {
  requestId:data.request_id,organizationId:data.organization_id,
  quoteId:data.quote_id,quoteRevision:data.quote_revision,
  invoiceId:data.stripe_invoice_id,annualInvoiceId:data.annual_invoice_id,
  eventId:data.stripe_event_id,subscriptionId:data.stripe_subscription_id,
  oldSeats:data.original_seats,requestedSeats:data.requested_seats,
  amountDueCents:amountDue,amountPaidCents:amountPaid,
  subtotalCents:subtotal,taxCents:tax,
  recordedAt:data.recorded_at,eventCreatedAt:data.event_created_at,
  paidAt:data.invoice_paid_at,grantsEntitlements:false,chargesLive:false
 };
}

/** Bounded single-query read for the founder dossier, never cross-tenant. */
export async function listEnterpriseQaSeatAmendmentEvidence(args:{
 organizationId:string;quoteId:string;requestIds:string[];
}):Promise<OwnerQaSeatAmendmentEvidence[]>{
 if(!enterpriseQaSeatAmendmentEvidenceReadEnabled())return [];
 if(!isUuid(args.organizationId)||!isUuid(args.quoteId)||
    !Array.isArray(args.requestIds)||args.requestIds.length>25||
    args.requestIds.some(id=>!isUuid(id)))
  throw Error('QA_SEAT_AMENDMENT_INVALID_IDENTIFIERS');
 const quote=await reviewOwnerDetail(args.quoteId);
 if(!quote||quote.quote.organizationId!==args.organizationId)
  throw Error('QA_SEAT_AMENDMENT_EVIDENCE_FORBIDDEN');
 if(!args.requestIds.length)return [];
 const {data,error}=await createAdminSupabase()
  .from('enterprise_modular_qa_seat_amendment_invoices')
  .select('request_id,organization_id,quote_id,quote_revision,stripe_invoice_id,annual_invoice_id,stripe_event_id,stripe_subscription_id,original_seats,requested_seats,amount_due_cents,amount_paid_cents,subtotal_cents,tax_cents,recorded_at,event_created_at,invoice_paid_at,stripe_livemode,evidence_kind')
  .eq('organization_id',args.organizationId).eq('quote_id',args.quoteId)
  .in('request_id',args.requestIds).limit(26);
 if(error||!data||data.length>25)
  throw Error('QA_SEAT_AMENDMENT_EVIDENCE_READ_FAILED');
 const allowed=new Set(args.requestIds);
 return data.map(row=>{
  if(!allowed.has(row.request_id))
   throw Error('QA_SEAT_AMENDMENT_EVIDENCE_CROSS_TENANT');
  return normalizeQaSeatInvoiceEvidence(row,{
   organizationId:args.organizationId,quoteId:args.quoteId,
   requestId:row.request_id
  });
 });
}
