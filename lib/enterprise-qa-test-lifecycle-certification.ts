/**
 * Read-only QA evidence ladder for ONE founder-reviewed quote.
 * A collection of unrelated paid invoices, requests and owner reviews
 * must never be added together to manufacture a completed scenario.
 * No sandbox object or provider mutation is performed here.
 */
export type QaJourneyPaidTerm={
 invoiceId:string;subscriptionId:string;quoteRevision:number;
 organizationId:string;quoteId:string;
 kind:'paid_test'|'renewal_paid_test';seats:number;
 pretaxCents:number;taxCents:number;totalCents:number;paidThrough:string;
};
export type QaJourneySeatRequest={
 requestId:string;organizationId:string;quoteId:string;
 quoteRevision:number;subscriptionId:string;oldSeats:number;requestedSeats:number;
 direction:'increase'|'decrease';
 paidThrough:string;status:'submitted'|'approved_for_qa_review'|'rejected';
};
export type QaJourneyAmendment={
 requestId:string;organizationId:string;quoteId:string;quoteRevision:number;
 subscriptionId:string;annualInvoiceId:string;invoiceId:string;
 oldSeats:number;requestedSeats:number;paidAt:string;
 amountDueCents:number;amountPaidCents:number;
};
export type QaJourneyStage='owner_quote'|'signed_annual'|'customer_request'|
 'owner_review'|'paid_increase'|'signed_renewal';
export type QaJourneyReport={
 status:'not_started'|'in_progress'|'qa_chain_observed'|'evidence_incomplete';
 completed:number;total:6;verifiedPercent:number;
 stages:readonly {key:QaJourneyStage;verified:boolean;detail:string}[];
 canChargeLive:false;grantsEntitlements:false;certifiesProduction:false;
};
const uuid=(s:string)=>/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(s);
const provider=(s:string,p:string)=>new RegExp('^'+p+'[A-Za-z0-9]+$').test(s);
const validDate=(s:string)=>typeof s==='string'&&Number.isFinite(Date.parse(s));
/**
 * All inputs MUST originate from independently owner-authorized, tenant-
 * scoped read functions. This function rechecks identities and ordering.
 */
export function assessEnterpriseQaLifecycle(args:{
 organizationId:string;quoteId:string;quoteRevision:number;
 ownerApproved:boolean;amountVerified:boolean;nowEpochMs:number;
 paidTerms:readonly QaJourneyPaidTerm[];
 requests:readonly QaJourneySeatRequest[];
 amendments:readonly QaJourneyAmendment[];
 signedRenewal:{
  state:string;originalSeats:number;updatedSeats:number;
  invoiceId:string|null;requestId:string|null
 }|null;
 hasAllReadPermissions:boolean;anyReadError:boolean;inventoryTruncated:boolean;
}):QaJourneyReport{
 if(!uuid(args.organizationId)||!uuid(args.quoteId)||
    !Number.isSafeInteger(args.quoteRevision)||args.quoteRevision<1||
    !Number.isSafeInteger(args.nowEpochMs)||args.nowEpochMs<=0)
  throw Error('QA_LIFECYCLE_SCOPE_INVALID');
 const quoteOk=args.ownerApproved===true&&args.amountVerified===true;
 const approvedTerms=args.paidTerms.filter(t=>
  (t.kind==='paid_test'||t.kind==='renewal_paid_test')&&
  t.quoteRevision===args.quoteRevision&&
  t.organizationId===args.organizationId&&t.quoteId===args.quoteId&&
  provider(t.invoiceId,'in_')&&
  provider(t.subscriptionId,'sub_')&&
  Number.isSafeInteger(t.seats)&&t.seats>=5&&t.seats<=100000&&
  Number.isSafeInteger(t.pretaxCents)&&t.pretaxCents>0&&
  Number.isSafeInteger(t.taxCents)&&t.taxCents>=0&&
  t.totalCents===t.pretaxCents+t.taxCents&&
  validDate(t.paidThrough)&&Date.parse(t.paidThrough)>0);
 const candidates=args.requests.filter(r=>
  r.organizationId===args.organizationId&&r.quoteId===args.quoteId&&
  r.quoteRevision===args.quoteRevision&&uuid(r.requestId)&&
  provider(r.subscriptionId,'sub_')&&r.direction==='increase'&&
  Number.isSafeInteger(r.oldSeats)&&r.oldSeats>=5&&
  Number.isSafeInteger(r.requestedSeats)&&r.requestedSeats>r.oldSeats&&
  r.requestedSeats<=100000&&validDate(r.paidThrough)&&
  Date.parse(r.paidThrough)>0&&
  approvedTerms.some(t=>t.subscriptionId===r.subscriptionId&&
   t.seats===r.oldSeats&&Date.parse(t.paidThrough)===Date.parse(r.paidThrough)));
 const reviewed=candidates.filter(r=>r.status==='approved_for_qa_review');
 const matched=reviewed.flatMap(r=>args.amendments.filter(a=>
  a.requestId===r.requestId&&a.organizationId===args.organizationId&&
  a.quoteId===args.quoteId&&a.quoteRevision===r.quoteRevision&&
  a.subscriptionId===r.subscriptionId&&a.oldSeats===r.oldSeats&&
  a.requestedSeats===r.requestedSeats&&
  provider(a.invoiceId,'in_')&&provider(a.annualInvoiceId,'in_')&&
  a.invoiceId!==a.annualInvoiceId&&
  validDate(a.paidAt)&&Date.parse(a.paidAt)<=args.nowEpochMs&&
  Number.isSafeInteger(a.amountDueCents)&&a.amountDueCents>0&&
  a.amountPaidCents===a.amountDueCents&&
  approvedTerms.some(t=>t.invoiceId===a.annualInvoiceId&&
   t.subscriptionId===a.subscriptionId&&t.seats===a.oldSeats&&
   Date.parse(t.paidThrough)===Date.parse(r.paidThrough))
 ).map(a=>({r,a})));
 const renewal=matched.some(({r,a})=>
  args.signedRenewal?.state==='paid_renewal_recorded_test'&&
  args.signedRenewal?.requestId===r.requestId&&
  args.signedRenewal?.originalSeats===r.oldSeats&&
  args.signedRenewal?.updatedSeats===r.requestedSeats&&
  !!args.signedRenewal.invoiceId&&provider(args.signedRenewal.invoiceId,'in_')&&
  args.signedRenewal.invoiceId!==a.invoiceId&&
  args.signedRenewal.invoiceId!==a.annualInvoiceId);
 const facts:[
  QaJourneyStage,boolean,string
 ][]=[
  ['owner_quote',quoteOk,'Cotización de la misma empresa y revisión aprobada por Dirección'],
  ['signed_annual',quoteOk&&approvedTerms.length>0,
   'Anualidad TEST firmada, inicial o renovada, enlazada a esta revisión'],
  ['customer_request',quoteOk&&candidates.length>0,
   'Solicitud de aumento respaldada por la misma anualidad y empresa'],
  ['owner_review',quoteOk&&reviewed.length>0,
   'Autorización de Dirección distinta de la solicitud empresarial'],
  ['paid_increase',quoteOk&&matched.length>0,
   'Factura de aumento TEST íntegra, firmada y vinculada a la solicitud'],
  ['signed_renewal',quoteOk&&renewal,
   'Renovación anual de nueva cantidad con recibo firmado y conciliado']
 ];
 // No certification from partial, unreadable or unauthorised evidence.
 const trusted=args.hasAllReadPermissions===true&&
  args.anyReadError===false&&args.inventoryTruncated===false;
 const stages=facts.map(([key,verified,detail])=>({
  key,verified:trusted&&verified,detail
 }));
 const completed=stages.filter(s=>s.verified).length;
 return {
  status:!trusted?'evidence_incomplete':
   completed===6?'qa_chain_observed':
   completed===0?'not_started':'in_progress',
  completed,total:6,verifiedPercent:Math.floor(completed*100/6),
  stages,canChargeLive:false,grantsEntitlements:false,
  certifiesProduction:false
 };
}
