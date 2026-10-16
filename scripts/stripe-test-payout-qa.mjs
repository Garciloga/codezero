/** Stripe Test payout reconciliation. Default dry-run; explicit --apply-qa only. */
import Stripe from 'stripe';
import {createClient} from '@supabase/supabase-js';
import {collectStripeBalanceEvidence} from '../lib/stripe-balance-backfill.ts';
import {validatedStripePayout} from '../lib/stripe-payout-validation.ts';
const flags=process.argv.slice(2);
if(flags.some(x=>!['--dry-run','--apply-qa'].includes(x))||flags.length>1)
 throw Error('INVALID_PAYOUT_RUN_MODE');
const apply=flags.includes('--apply-qa');
const stripeKey=process.env.STRIPE_TEST_SECRET_KEY;
if(!stripeKey?.startsWith('sk_test_'))throw Error('STRIPE_TEST_ONLY');
const qa='https://lfbviwinvgcydgcpfezp.supabase.co';
if(apply&&(process.env.CODEZERO_ENVIRONMENT!=='sandbox'||
 process.env.NEXT_PUBLIC_SUPABASE_URL!==qa||
 !process.env.SUPABASE_SECRET_KEY||process.env.SUPABASE_SECRET_KEY.startsWith('sk_live_')))
 throw Error('EXCLUSIVE_QA_GUARD');
const stripe=new Stripe(stripeKey),payouts=[];let payoutCursor;
for(let page=0;page<=200;page++){
 const res=await stripe.payouts.list({limit:100,...(payoutCursor?{starting_after:payoutCursor}:{})});
 for(const payout of res.data){
  if(payouts.length>=20000)throw Error('PAYOUT_SCAN_LIMIT');
  if(payout.status==='failed'||payout.status==='canceled')continue;
  const members=await collectStripeBalanceEvidence(async cursor=>{
   const transactions=await stripe.balanceTransactions.list({payout:payout.id,limit:100,
    ...(cursor?{starting_after:cursor}:{})});
   if(transactions.data.some(t=>t.type!=='charge'&&t.type!=='refund'))
    throw Error('UNSUPPORTED_PAYOUT_COMPONENT');
   return {data:transactions.data.map(t=>({
    id:t.id,type:t.type,source:typeof t.source==='string'?t.source:t.source?.id??null,
    currency:t.currency,amount:t.amount,fee:t.fee,net:t.net,status:t.status
   })),has_more:transactions.has_more};
  });
  const validated=validatedStripePayout({
   id:payout.id,amount:payout.amount,currency:payout.currency,
   status:payout.status,livemode:payout.livemode
  },members);
  if(!validated||payout.livemode)throw Error('PAYOUT_RECONCILIATION_NOT_PROVEN');
  payouts.push(validated);
 }
 if(!res.has_more)break;
 if(!res.data.length||page===200)throw Error('PAYOUT_SCAN_INCOMPLETE');
 payoutCursor=res.data.at(-1).id;
}
if(apply){
 const supabase=createClient(qa,process.env.SUPABASE_SECRET_KEY,
  {auth:{autoRefreshToken:false,persistSession:false}});
 for(const p of payouts){
  const {data,error}=await supabase.rpc('finance_record_stripe_payout',{
   p_payout_id:p.payoutId,p_amount:p.amountCents,p_status:p.stripeStatus,
   p_transactions:p.transactionIds
  });
  if(error||data!==true)throw Error('QA_PAYOUT_EVIDENCE_REJECTED');
 }
}
console.log(JSON.stringify({mode:apply?'qa-applied':'dry-run',
 payoutCount:payouts.length,stripeMatched:payouts.length,
 bankConfirmed:false,bankStatementVerified:false}));
