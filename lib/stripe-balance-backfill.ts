import {stripeBalanceEvidence,type StripeBalanceEvidence,type StripeBalanceSource} from './stripe-balance-evidence.ts';
type Page={data:StripeBalanceSource[];has_more:boolean};
export async function collectStripeBalanceEvidence(
 list:(cursor?:string)=>Promise<Page>,limit=20000):Promise<StripeBalanceEvidence[]>{
 const evidence:StripeBalanceEvidence[]=[],seen=new Set<string>();
 let cursor:string|undefined;
 while(true){
  const result=await list(cursor);
  if(!Array.isArray(result.data)||result.data.length>100)throw Error('STRIPE_PAGE_INVALID');
  if(result.has_more&&result.data.length===0)throw Error('STRIPE_CURSOR_STALLED');
  for(const transaction of result.data){
   if(seen.has(transaction.id))throw Error('STRIPE_CURSOR_DUPLICATE');
   seen.add(transaction.id);
   if(seen.size>limit)throw Error('STRIPE_BALANCE_LIMIT');
   if(transaction.type==='charge'||transaction.type==='refund'){
    const row=stripeBalanceEvidence(transaction);
    if(!row)throw Error('STRIPE_BALANCE_INVALID');
    evidence.push(row);
   }
  }
  if(!result.has_more)break;
  const next=result.data.at(-1)?.id;
  if(!next||next===cursor)throw Error('STRIPE_CURSOR_STALLED');
  cursor=next;
 }
 return evidence;
}
export async function replayStripeBalanceEvidence(rows:readonly StripeBalanceEvidence[],
 record:(row:StripeBalanceEvidence)=>PromiseLike<{data:unknown;error:unknown}>){
 const ids=new Set<string>();let recorded=0;
 for(const row of rows){
  if(ids.has(row.transactionId))throw Error('STRIPE_REPLAY_DUPLICATE');
  ids.add(row.transactionId);
 }
 for(const row of rows){
  const {data,error}=await record(row);
  if(error||data!==true)throw Error('STRIPE_REPLAY_WRITE_FAILED');
  recorded++;
 }
 return recorded;
}
