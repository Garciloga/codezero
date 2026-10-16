/** Authoritative per-transaction Stripe balance evidence, not bank-settled cash. */
export type StripeBalanceSource={
 id:string;currency:string;type:string;source:string|null;
 amount:number;fee:number;net:number;status:string;
};
const safeInt=(n:unknown):n is number=>
 typeof n==='number'&&Number.isSafeInteger(n)&&Math.abs(n)<=99999999999;
export type StripeBalanceEvidence={
 transactionId:string;sourceId:string;kind:'charge'|'refund';
 amountCents:number;feeCents:number;netCents:number;status:'pending'|'available';
};
export function stripeBalanceEvidence(tx:StripeBalanceSource):StripeBalanceEvidence|null{
 if(!/^txn_[A-Za-z0-9]+$/.test(tx.id)||tx.currency!=='mxn'||
  (tx.type!=='charge'&&tx.type!=='refund')||
  typeof tx.source!=='string'||
  !(tx.type==='charge'?/^ch_[A-Za-z0-9]+$/.test(tx.source):/^re_[A-Za-z0-9]+$/.test(tx.source))||
  (tx.status!=='pending'&&tx.status!=='available')||
  !safeInt(tx.amount)||!safeInt(tx.fee)||!safeInt(tx.net)||
  tx.fee<0||tx.net!==tx.amount-tx.fee||
  (tx.type==='charge'&&tx.amount<=0)||
  (tx.type==='refund'&&tx.amount>=0))return null;
 return {transactionId:tx.id,sourceId:tx.source,kind:tx.type,
  amountCents:tx.amount,feeCents:tx.fee,netCents:tx.net,status:tx.status};
}
