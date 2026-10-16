import {stripeBalanceEvidence,type StripeBalanceEvidence} from './stripe-balance-evidence.ts';
export type StripePayoutSource={
 id:string;amount:number;currency:string;status:string;livemode:boolean
};
export type PayoutEvidence={
 payoutId:string;amountCents:number;stripeStatus:string;
 transactionIds:string[];memberNetCents:number;stripeMatched:true;bankConfirmed:false
};
const validCent=(v:unknown):v is number=>Number.isSafeInteger(v)&&typeof v==='number'&&Math.abs(v)<=99999999999;
export function validatedStripePayout(payout:StripePayoutSource,rows:readonly StripeBalanceEvidence[]):PayoutEvidence|null{
 if(!/^po_[A-Za-z0-9]+$/.test(payout.id)||payout.currency!=='mxn'||
  !['pending','in_transit','paid'].includes(payout.status)||
  !validCent(payout.amount)||payout.amount<=0||!Array.isArray(rows)||
  rows.length===0||rows.length>20000)return null;
 const seen=new Set<string>();let net=0;
 for(const row of rows){
  const r=stripeBalanceEvidence({id:row.transactionId,type:row.kind,source:row.sourceId,
   currency:'mxn',amount:row.amountCents,fee:row.feeCents,net:row.netCents,status:row.status});
  if(!r||r.status!=='available'||seen.has(r.transactionId))return null;
  seen.add(r.transactionId);net+=r.netCents;
  if(!Number.isSafeInteger(net))return null;
 }
 if(net!==payout.amount)return null;
 return {payoutId:payout.id,amountCents:payout.amount,stripeStatus:payout.status,
  transactionIds:[...seen],memberNetCents:net,stripeMatched:true,bankConfirmed:false};
}
