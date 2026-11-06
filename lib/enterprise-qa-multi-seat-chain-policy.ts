/**
 * Phase 31: read-only proof of a sequence of TEST seat increases.
 * The CURRENT SQL and Stripe executor still permit one attempt PER
 * subscription; a verified chain here is diagnostic, not permission
 * to start another provider operation or replay a prior invoice.
 */
export type QaChainOriginalAnnual={
 invoiceId:string;subscriptionId:string;organizationId:string;
 quoteId:string;quoteRevision:number;priceId:string;
 seats:number;paidThrough:string;kind:'paid_test'|'renewal_paid_test';
};
export type QaChainRequest={
 requestId:string;organizationId:string;quoteId:string;
 quoteRevision:number;subscriptionId:string;priceId:string;
 oldSeats:number;requestedSeats:number;paidThrough:string;
 direction:'increase'|'decrease';
 status:'submitted'|'approved_for_qa_review'|'rejected';
};
export type QaChainAmendment={
 invoiceId:string;annualInvoiceId:string;eventId:string;
 requestId:string;subscriptionId:string;organizationId:string;
 quoteId:string;quoteRevision:number;
 oldSeats:number;requestedSeats:number;paidAt:string;
 amountDueCents:number;amountPaidCents:number;
};
export type QaMultiSeatChainReport={
 state:'no_signed_annual'|'awaiting_first_increase'|
  'first_increase_paid_test'|'sequential_chain_observed_read_only'|
  'conflicting_evidence'|'evidence_incomplete';
 verifiedIncreases:number;
 verifiedSeats:number|null;
 initialSeats:number|null;
 subscriptionId:string|null;
 invoiceIds:readonly string[];
 blockers:readonly string[];
 nextIncreaseExecutorEnabled:false;
 requiresV2ReservationAndSignedReceipt:true;
 canModifyStripe:false;grantsEntitlements:false;liveCharge:false;
};
const uuid=(s:string)=>/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(s);
const stripeId=(s:string,p:string)=>new RegExp('^'+p+'[A-Za-z0-9]+$').test(s);
const validTime=(s:string)=>typeof s==='string'&&Number.isSafeInteger(Date.parse(s))&&Date.parse(s)>0;
const validSeats=(n:number)=>Number.isSafeInteger(n)&&n>=5&&n<=100000;
/**
 * Caller is the independently authorized founder dossier. This policy
 * enforces scope a SECOND time; it never trusts a joined request blindly.
 * On any truncated/missing read, no history may be certified.
 */
export function assessEnterpriseQaMultiSeatChain(args:{
 organizationId:string;quoteId:string;quoteRevision:number;
 annualTerms:readonly QaChainOriginalAnnual[];
 requests:readonly QaChainRequest[];
 amendments:readonly QaChainAmendment[];
 readsComplete:boolean;
}):QaMultiSeatChainReport{
 if(!uuid(args.organizationId)||!uuid(args.quoteId)||
    !Number.isSafeInteger(args.quoteRevision)||args.quoteRevision<1)
  throw Error('QA_MULTI_SEAT_CHAIN_SCOPE_INVALID');
 const result=(state:QaMultiSeatChainReport['state'],x:{
  seats?:number|null;initial?:number|null;subscription?:string|null;
  invoices?:string[];count?:number;blockers?:string[];
 }={}):QaMultiSeatChainReport=>({
  state,verifiedIncreases:x.count??0,verifiedSeats:x.seats??null,
  initialSeats:x.initial??null,subscriptionId:x.subscription??null,
  invoiceIds:x.invoices??[],blockers:x.blockers??[],
  nextIncreaseExecutorEnabled:false,requiresV2ReservationAndSignedReceipt:true,
  canModifyStripe:false,grantsEntitlements:false,liveCharge:false
 });
 if(!args.readsComplete||args.annualTerms.length>25||
    args.requests.length>25||args.amendments.length>25)
  return result('evidence_incomplete',{blockers:['QA_MULTI_SEAT_HISTORY_INCOMPLETE']});
 if(args.annualTerms.some(t=>
    t.organizationId!==args.organizationId||t.quoteId!==args.quoteId||
    t.quoteRevision!==args.quoteRevision||
    !stripeId(t.invoiceId,'in_')||!stripeId(t.subscriptionId,'sub_')||
    !stripeId(t.priceId,'price_')||!validSeats(t.seats)||
    !validTime(t.paidThrough)||
    !['paid_test','renewal_paid_test'].includes(t.kind))||
   args.requests.some(r=>
    r.organizationId!==args.organizationId||r.quoteId!==args.quoteId||
    r.quoteRevision!==args.quoteRevision||!uuid(r.requestId)||
    !stripeId(r.subscriptionId,'sub_')||!stripeId(r.priceId,'price_'))||
   args.amendments.some(a=>
    a.organizationId!==args.organizationId||a.quoteId!==args.quoteId||
    a.quoteRevision!==args.quoteRevision||!uuid(a.requestId)||
    !stripeId(a.subscriptionId,'sub_')||
    !stripeId(a.invoiceId,'in_')||!stripeId(a.annualInvoiceId,'in_')||
    !stripeId(a.eventId,'evt_')))
  return result('conflicting_evidence',{blockers:['QA_MULTI_SEAT_TENANT_OR_IDENTITY_CONFLICT']});
 if(!args.annualTerms.length){
  return result(args.amendments.length?'conflicting_evidence':'no_signed_annual',{
   blockers:args.amendments.length?['QA_MULTI_SEAT_ANNUAL_TERM_MISSING']:[]
  });
 }
 // A customer may have multiple contracts under a quote. Never select a
 // random one or combine separate subscriptions into a chain.
 const subscriptions=new Set(args.annualTerms.map(t=>t.subscriptionId));
 for(const a of args.amendments)subscriptions.add(a.subscriptionId);
 if(subscriptions.size!==1)
  return result('conflicting_evidence',{blockers:['QA_MULTI_SEAT_AMBIGUOUS_SUBSCRIPTION']});
 const subscription=[...subscriptions][0];
 const originalIds=new Set(args.amendments.map(a=>a.annualInvoiceId));
 if(originalIds.size>1)
  return result('conflicting_evidence',{blockers:['QA_MULTI_SEAT_MULTIPLE_ANNUAL_BASES']});
 // A newer paid annual term can exist after a renewal; the chain under
 // review must refer to one EXACT paid invoice/term.
 const baseInvoices=originalIds.size?
  args.annualTerms.filter(t=>t.invoiceId===[...originalIds][0]):
  args.annualTerms;
 if(baseInvoices.length!==1)
  return result('conflicting_evidence',{blockers:['QA_MULTI_SEAT_ANNUAL_BASE_AMBIGUOUS']});
 const base=baseInvoices[0];
 const blocking={
  seats:base.seats,initial:base.seats,subscription,blockers:[] as string[]
 };
 if(!args.amendments.length)return result('awaiting_first_increase',blocking);
 const sorted=[...args.amendments].sort((a,b)=>
  Date.parse(a.paidAt)-Date.parse(b.paidAt)||a.invoiceId.localeCompare(b.invoiceId));
 let seats=base.seats,lastPaidAt=0;
 const ids=new Set<string>([base.invoiceId]);
 const requestIds=new Set<string>(),events=new Set<string>();
 const invoiceIds:string[]=[];
 for(const a of sorted){
  const paid=Date.parse(a.paidAt);
  const matchingRequests=args.requests.filter(r=>r.requestId===a.requestId);
  const req=matchingRequests.length===1?matchingRequests[0]:null;
  if(!validTime(a.paidAt)||paid<=lastPaidAt||
     paid>=Date.parse(base.paidThrough)||
     a.annualInvoiceId!==base.invoiceId||
     a.subscriptionId!==base.subscriptionId||
     !validSeats(a.oldSeats)||!validSeats(a.requestedSeats)||
     a.oldSeats!==seats||a.requestedSeats<=a.oldSeats||
     !Number.isSafeInteger(a.amountDueCents)||a.amountDueCents<=0||
     a.amountPaidCents!==a.amountDueCents||
     ids.has(a.invoiceId)||events.has(a.eventId)||requestIds.has(a.requestId)||
     !req||req.subscriptionId!==base.subscriptionId||
     req.priceId!==base.priceId||
     req.oldSeats!==a.oldSeats||req.requestedSeats!==a.requestedSeats||
     req.direction!=='increase'||req.status!=='approved_for_qa_review'||
     !validTime(req.paidThrough)||
     Date.parse(req.paidThrough)!==Date.parse(base.paidThrough))
   return result('conflicting_evidence',{
    ...blocking,blockers:['QA_MULTI_SEAT_SEQUENCE_OR_PAYMENT_CONFLICT']
   });
  seats=a.requestedSeats;
  lastPaidAt=paid;
  ids.add(a.invoiceId);events.add(a.eventId);requestIds.add(a.requestId);
  invoiceIds.push(a.invoiceId);
 }
 return result(sorted.length===1?'first_increase_paid_test':
  'sequential_chain_observed_read_only',{
  initial:base.seats,seats,subscription,
  count:sorted.length,invoices:invoiceIds
 });
}
