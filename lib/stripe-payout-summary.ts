type PayoutRow={payout_id:string;amount_cents:number;stripe_status:string;bank_confirmed:boolean;member_count:number};
export function stripePayoutSummary(rows:unknown){
 if(!Array.isArray(rows)||rows.length>20000)throw Error('PAYOUT_REPORT_LIMIT');
 const ids=new Set<string>();let amount=0,paid=0,inTransit=0,pending=0,members=0;
 for(const row of rows as PayoutRow[]){
  if(!row||typeof row!=='object'||!/^po_[A-Za-z0-9]+$/.test(row.payout_id)||
   !Number.isSafeInteger(row.amount_cents)||row.amount_cents<=0||
   !Number.isSafeInteger(row.member_count)||row.member_count<=0||
   row.bank_confirmed!==false||!['pending','in_transit','paid'].includes(row.stripe_status)||
   ids.has(row.payout_id))throw Error('PAYOUT_REPORT_INVALID');
  ids.add(row.payout_id);
  amount+=row.amount_cents;members+=row.member_count;
  if(row.stripe_status==='paid')paid+=row.amount_cents;
  else if(row.stripe_status==='in_transit')inTransit+=row.amount_cents;
  else pending+=row.amount_cents;
 }
 if(![amount,members,paid,inTransit,pending].every(Number.isSafeInteger))throw Error('PAYOUT_REPORT_OVERFLOW');
 return {count:rows.length,memberCount:members,amountCents:amount,
  stripePaidCents:paid,stripeInTransitCents:inTransit,stripePendingCents:pending,
  bankConfirmedCents:0,bankVerificationAvailable:false as const};
}
