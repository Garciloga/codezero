import {randomUUID} from 'node:crypto';
type Rpc={rpc:(name:string,args:Record<string,unknown>)=>PromiseLike<{data:unknown;error:unknown}>};
export async function claimStripeEvent(admin:Rpc,event:{id:string;type:string}){
 const token=randomUUID();const r=await admin.rpc('stripe_claim_webhook_event',{p_event_id:event.id,p_event_type:event.type,p_claim:token});
 if(r.error||!['claimed','processed','busy'].includes(String(r.data)))throw Error('WEBHOOK_CLAIM_FAILED');return {token,state:r.data as 'claimed'|'processed'|'busy'};
}
export async function finishStripeEvent(admin:Rpc,eventId:string,token:string,success:boolean){
 const r=await admin.rpc('stripe_finish_webhook_event',{p_event_id:eventId,p_claim:token,p_success:success,p_error:success?null:'WEBHOOK_PROCESSING_FAILED'});
 if(r.error||r.data!==true)throw Error('WEBHOOK_LEASE_LOST');
}
