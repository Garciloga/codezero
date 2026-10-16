import {stripeBalanceEventPointer,stripeBalanceEventEvidence} from './stripe-webhook-balance.ts';
import type {StripeBalanceSource,StripeBalanceEvidence} from './stripe-balance-evidence.ts';
export async function captureStripeBalanceEvidence(
 event:{type:string;data:{object:unknown}},
 retrieve:(transactionId:string)=>Promise<StripeBalanceSource>,
 record:(e:StripeBalanceEvidence)=>PromiseLike<{data:unknown;error:unknown}>
):Promise<'ignored'|'recorded'>{
 const ptr=stripeBalanceEventPointer(event);
 if(!ptr)return 'ignored';
 const tx=await retrieve(ptr.transactionId);
 const evidence=stripeBalanceEventEvidence(ptr,tx);
 const {data,error}=await record(evidence);
 if(error||data!==true)throw Error('STRIPE_BALANCE_LEDGER_UNAVAILABLE');
 return 'recorded';
}
