import 'server-only';
import Stripe from 'stripe';
import {createAdminSupabase} from './admin';
import {balanceRow,payoutRow,type BalanceRow,type PayoutRow} from './stripe-reconciliation';
const MAX_TRANSACTIONS=2000,MAX_PAYOUTS=200,PAYOUT_PAGE=300;
/** Imports balance transactions and payouts for a window. Read-only on Stripe; rows are upserted by Stripe id. */
export async function syncStripeBalance(actor:string|null,start:Date,end:Date,client?:Stripe,admin=createAdminSupabase()){
 const key=process.env.STRIPE_SECRET_KEY;if(!client&&!key)return {state:'not_configured' as const};
 const stripe=client??new Stripe(key!);
 const claim=await admin.rpc('finance_stripe_claim_sync',{p_actor:actor,p_start:start.toISOString(),p_end:end.toISOString()});
 if(claim.error)throw Error('SYNC_UNAVAILABLE');if(!claim.data)return {state:'busy' as const};
 const run=claim.data as string,created={gte:Math.floor(start.getTime()/1000),lt:Math.floor(end.getTime()/1000)};
 let transactions=0,payouts=0,partial=false;
 try{
  const rows:BalanceRow[]=[];
  for await(const t of stripe.balanceTransactions.list({created,limit:100})){if(rows.length>=MAX_TRANSACTIONS){partial=true;break;}const row=balanceRow(t);if(row)rows.push(row);}
  const payoutRows:PayoutRow[]=[];
  for await(const p of stripe.payouts.list({created,limit:100})){if(payoutRows.length>=MAX_PAYOUTS){partial=true;break;}const row=payoutRow(p);if(row)payoutRows.push(row);}
  // Transactions settled by each payout: only automatic payouts expose this list in Stripe.
  const byPayout=new Map<string,string>();
  for(const p of payoutRows.filter(p=>p.automatic&&p.status==='paid')){
   let n=0;for await(const t of stripe.balanceTransactions.list({payout:p.id,limit:100})){if(++n>PAYOUT_PAGE){partial=true;break;}const row=balanceRow(t,p.id);if(!row)continue;byPayout.set(row.id,p.id);if(!rows.some(r=>r.id===row.id))rows.push(row);}
  }
  for(const r of rows)r.payout_id=byPayout.get(r.id)??r.payout_id;
  for(let i=0;i<rows.length;i+=200){
   const chunk=rows.slice(i,i+200);
   // Immutable amounts: first write wins; payout membership is filled once known.
   const saved=await admin.from('finance_stripe_balance_transactions').upsert(chunk,{onConflict:'id',ignoreDuplicates:true});if(saved.error)throw Error('TRANSACTIONS_UNAVAILABLE');
   for(const r of chunk.filter(r=>r.payout_id)){const link=await admin.from('finance_stripe_balance_transactions').update({payout_id:r.payout_id}).eq('id',r.id).is('payout_id',null);if(link.error)throw Error('TRANSACTIONS_UNAVAILABLE');}
   transactions+=chunk.length;
  }
  if(payoutRows.length){const saved=await admin.from('finance_stripe_payouts').upsert(payoutRows.map(p=>({...p,updated_at:new Date().toISOString()})),{onConflict:'id'});if(saved.error)throw Error('PAYOUTS_UNAVAILABLE');payouts=payoutRows.length;
   const reconciled=await admin.rpc('finance_stripe_reconcile_payouts',{p_ids:payoutRows.map(p=>p.id)});if(reconciled.error)throw Error('RECONCILE_UNAVAILABLE');}
  await admin.rpc('finance_stripe_finish_sync',{p_run:run,p_state:partial?'partial':'completed',p_transactions:transactions,p_payouts:payouts});
  return {state:partial?'partial' as const:'completed' as const,transactions,payouts};
 }catch(error){
  await admin.rpc('finance_stripe_finish_sync',{p_run:run,p_state:'failed',p_transactions:transactions,p_payouts:payouts});
  throw error instanceof Error?error:Error('SYNC_FAILED');
 }
}
