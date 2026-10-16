/** Stripe TEST only. Default dry-run; --apply-qa writes solely to the exact QA project. */
import Stripe from 'stripe';
import {createClient} from '@supabase/supabase-js';
import {collectStripeBalanceEvidence,replayStripeBalanceEvidence} from '../lib/stripe-balance-backfill.ts';
import {stripeBalanceSummary} from '../lib/stripe-balance-summary.ts';
const args=process.argv.slice(2);
if(args.some(x=>!['--dry-run','--apply-qa'].includes(x))||args.includes('--dry-run')&&args.includes('--apply-qa'))
 throw Error('EXPECTED_DRY_RUN_OR_APPLY_QA');
const apply=args.includes('--apply-qa');
const key=process.env.STRIPE_TEST_SECRET_KEY;
if(!key?.startsWith('sk_test_'))throw Error('STRIPE_TEST_SECRET_REQUIRED');
const qa='https://lfbviwinvgcydgcpfezp.supabase.co';
if(apply&&(process.env.CODEZERO_ENVIRONMENT!=='sandbox'||
 process.env.NEXT_PUBLIC_SUPABASE_URL!==qa||!process.env.SUPABASE_SECRET_KEY))
 throw Error('ISOLATED_SUPABASE_QA_REQUIRED');
const stripe=new Stripe(key);
const rows=await collectStripeBalanceEvidence(async cursor=>{
 const r=await stripe.balanceTransactions.list({limit:100,...(cursor?{starting_after:cursor}:{})});
 return {data:r.data.map(x=>({id:x.id,source:typeof x.source==='string'?x.source:x.source?.id??null,
 type:x.type,currency:x.currency,amount:x.amount,fee:x.fee,net:x.net,status:x.status})),has_more:r.has_more};
});
const summary=stripeBalanceSummary(rows);
if(apply){
 const db=createClient(qa,process.env.SUPABASE_SECRET_KEY,{auth:{autoRefreshToken:false,persistSession:false}});
 await replayStripeBalanceEvidence(rows,row=>db.rpc('finance_record_stripe_balance',{
  p_transaction_id:row.transactionId,p_source_id:row.sourceId,p_kind:row.kind,
  p_amount_cents:row.amountCents,p_fee_cents:row.feeCents,
  p_net_cents:row.netCents,p_status:row.status
 }));
}
console.log(JSON.stringify({environment:'Stripe Test + Supabase QA',mode:apply?'qa-applied':'dry-run',
 records:rows.length,...summary}));
