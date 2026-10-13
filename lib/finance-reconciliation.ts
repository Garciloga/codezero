/**
 * Finance reconciliation engine. DRAFT: offers review candidates only.
 * Never settles an obligation, grants access, or generates a fiscal invoice.
 * All amounts use integer MXN centavos to avoid floating-point drift.
 */
export type ReconcileObligation={
 id:string; direction:'receivable'|'payable';currency:'MXN';
 totalMinor:number;paidMinor:number;state:'open'|'cancelled';
};
export type ReconcileMovement={
 source:'stripe'|'bank'|'manual';externalId:string;
 obligationId?:string;kind:'collection'|'disbursement'|'refund'|'fee';
 amountMinor:number;currency:string;occurredOn:string;
 state:'settled'|'pending'|'failed';
};
export type ReconciliationDecision={
 key:string; status:'matchable'|'duplicate'|'review'|'conflict';
 reason:string;obligationId:string|null;amountMinor:number;
};
const validMinor=(n:number)=>Number.isSafeInteger(n)&&n>0&&n<=999_999_999_999;
const validDate=(s:string)=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&!Number.isNaN(Date.parse(s+'T00:00:00Z'))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s;
const keyOf=(m:ReconcileMovement)=>m.source+':'+m.externalId;
const fingerprint=(m:ReconcileMovement)=>JSON.stringify([m.source,m.externalId,m.kind,m.amountMinor,m.currency,m.occurredOn,m.obligationId??'',m.state]);
export function proposeFinanceReconciliation(
 movements:ReconcileMovement[], obligations:ReconcileObligation[], alreadyRecordedKeys:ReadonlySet<string>=new Set()
){
 const byId=new Map(obligations.map(o=>[o.id,o]));
 const seen=new Map<string,string>();
 const proposedByObligation=new Map<string,number>();
 const decisions:ReconciliationDecision[]=[];
 for(const m of movements){
  const key=keyOf(m),fp=fingerprint(m);
  let status:ReconciliationDecision['status']='review';
  let reason='UNMATCHED';
  const o=m.obligationId?byId.get(m.obligationId):undefined;
  if(!/^(stripe|bank|manual):[A-Za-z0-9_:\-]{6,128}$/.test(key)||!validMinor(m.amountMinor)||!validDate(m.occurredOn)){
    reason='INVALID_EVIDENCE';
  }else if(seen.has(key)){
    status=seen.get(key)===fp?'duplicate':'conflict';
    reason=status==='duplicate'?'DUPLICATE_IN_BATCH':'EVIDENCE_KEY_CONFLICT';
  }else{
    seen.set(key,fp);
    if(alreadyRecordedKeys.has(key)){status='duplicate';reason='ALREADY_RECORDED';}
    else if(m.state!=='settled')reason='NOT_SETTLED';
    else if(m.currency!=='MXN')reason='UNSUPPORTED_CURRENCY';
    else if(m.kind==='fee')reason='FEE_REQUIRES_SEPARATE_EXPENSE';
    else if(m.kind==='refund')reason='REFUND_REQUIRES_REVERSAL_REVIEW';
    else if(!o)reason='OBLIGATION_NOT_FOUND_OR_UNSCOPED';
    else if(o.state!=='open')reason='OBLIGATION_CANCELLED';
    else if(o.currency!=='mXn'.toUpperCase())reason='OBLIGATION_CURRENCY_MISMATCH';
    else if((m.kind==='collection'?'receivable':'payable')!==o.direction)reason='DIRECTION_MISMATCH';
    else if(!validMinor(o.totalMinor)||!Number.isSafeInteger(o.paidMinor)||o.paidMinor<0||o.paidMinor>o.totalMinor)reason='INVALID_OBLIGATION_BALANCE';
    else{
      const prior=proposedByObligation.get(o.id)??0;
      const remaining=o.totalMinor-o.paidMinor-prior;
      if(m.amountMinor>remaining)reason='EXCEEDS_REMAINING';
      else{
        status='matchable';reason='REQUIRES_HUMAN_APPROVAL';
        proposedByObligation.set(o.id,prior+m.amountMinor);
      }
    }
  }
  decisions.push({key,status,reason,obligationId:o?.id??null,amountMinor:m.amountMinor});
 }
 const counts={matchable:0,duplicate:0,review:0,conflict:0};
 for(const d of decisions)counts[d.status]++;
 const proposedAmountMinor=decisions.filter(d=>d.status==='matchable').reduce((sum,d)=>sum+d.amountMinor,0);
 return {decisions,counts,proposedAmountMinor,
  readyForReview:counts.conflict===0,
  automaticallyPosted:false as const,cfdiVerified:false as const};
}
