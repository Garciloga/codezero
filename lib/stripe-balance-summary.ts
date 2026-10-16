import {stripeBalanceEvidence,type StripeBalanceEvidence} from './stripe-balance-evidence';
export function stripeBalanceSummary(rows:readonly StripeBalanceEvidence[]){
 if(!Array.isArray(rows)||rows.length>20000)throw Error('BALANCE_LIMIT');
 const ids=new Set<string>();let charges=0,refunds=0,fees=0,net=0,pending=0,available=0;
 for(const r of rows){
  const v=stripeBalanceEvidence({id:r.transactionId,source:r.sourceId,type:r.kind,currency:'mxn',amount:r.amountCents,fee:r.feeCents,net:r.netCents,status:r.status});
  if(!v||ids.has(r.transactionId))throw Error('BALANCE_INVALID');
  ids.add(r.transactionId);
  if(r.kind==='charge')charges+=r.amountCents;else refunds-=r.amountCents;
  fees+=r.feeCents;net+=r.netCents;
  if(r.status==='pending')pending+=r.netCents;else available+=r.netCents;
 }
 if(![charges,refunds,fees,net,pending,available].every(Number.isSafeInteger))throw Error('BALANCE_OVERFLOW');
 return {charges,refunds,fees,net,pending,available,bankSettled:false as const};
}
