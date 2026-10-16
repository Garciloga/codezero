import {stripeBalanceEvidence,type StripeBalanceEvidence,type StripeBalanceSource} from './stripe-balance-evidence.ts';
type Event={type:string;data:{object:unknown}};
type Pointer={kind:'charge'|'refund';sourceId:string;transactionId:string};
export function stripeBalanceEventPointer(event:Event):Pointer|null {
 const kind=event.type==='charge.succeeded'||event.type==='charge.updated'?'charge':
  event.type==='refund.updated'||event.type==='refund.created'?'refund':null;
 if(!kind)return null;
 const obj=event.data.object;
 if(!obj||typeof obj!=='object')throw Error('INVALID_SIGNED_BALANCE_EVENT');
 const src=obj as Record<string,unknown>;
 const sourceId=src.id;
 const expected=kind==='charge'?/^ch_[A-Za-z0-9]+$/:/^re_[A-Za-z0-9]+$/;
 if(typeof sourceId!=='string'||!expected.test(sourceId))throw Error('INVALID_BALANCE_SOURCE');
 if(src.status!=='succeeded')return null;
 const raw=src.balance_transaction;
 const transactionId=typeof raw==='string'?raw:
   raw&&typeof raw==='object'&&'id' in raw?raw.id:null;
 if(typeof transactionId!=='string'||!/^txn_[A-Za-z0-9]+$/.test(transactionId))
  throw Error('BALANCE_TRANSACTION_NOT_READY');
 return {kind,sourceId,transactionId};
}
export function stripeBalanceEventEvidence(pointer:Pointer,transaction:StripeBalanceSource):StripeBalanceEvidence{
 if(transaction.id!==pointer.transactionId)throw Error('BALANCE_TRANSACTION_CHANGED');
 const result=stripeBalanceEvidence(transaction);
 if(!result||result.kind!==pointer.kind||result.sourceId!==pointer.sourceId)
  throw Error('STRIPE_BALANCE_SOURCE_MISMATCH');
 return result;
}
