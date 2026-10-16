/** Read-only Stripe TEST balance diagnostics. Never charge, refund, or use a live key. */
import Stripe from 'stripe';
import {stripeBalanceEvidence} from '../lib/stripe-balance-evidence.ts';
const key=process.env.STRIPE_TEST_SECRET_KEY;
if(!key?.startsWith('sk_test_'))throw Error('TEST_KEY_REQUIRED');
const stripe=new Stripe(key);let last,seen=0,charge=0,refund=0,fees=0,net=0,pending=0;
for(let page=0;page<201;page++){
 const result=await stripe.balanceTransactions.list({limit:100,...(last?{starting_after:last}:{})});
 for(const row of result.data){
  seen++;if(seen>20000)throw Error('TEST_BALANCE_LIMIT');
  if(row.type!=='charge'&&row.type!=='refund')continue;
  const src=typeof row.source==='string'?row.source:row.source?.id??null;
  const tx=stripeBalanceEvidence({id:row.id,source:src,type:row.type,
   currency:row.currency,amount:row.amount,fee:row.fee,net:row.net,status:row.status});
  if(!tx)throw Error('INVALID_STRIPE_TEST_BALANCE');
  if(tx.kind==='charge')charge+=tx.amountCents;else refund-=tx.amountCents;
  fees+=tx.feeCents;net+=tx.netCents;if(tx.status==='pending')pending++;
 }
 if(!result.has_more)break;
 if(result.data.length===0||page===200)throw Error('INCOMPLETE_TEST_BALANCE');
 last=result.data.at(-1).id;
}
console.log(JSON.stringify({environment:'test',readOnly:true,seen,
 chargeGrossCents:charge,refundGrossCents:refund,feeCents:fees,
 netCents:net,pendingTransactions:pending,bankSettlementVerified:false}));
