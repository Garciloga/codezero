import type Stripe from 'stripe';
import type {createAdminSupabase} from '../../admin';
/** Routing only. Fulfillment still verifies Stripe's object graph, price and persisted ownership. */
export async function ownsTalentEvent(stripe:Stripe,db:ReturnType<typeof createAdminSupabase>,event:Stripe.Event){
 if(!['checkout.session.completed','checkout.session.async_payment_succeeded','customer.subscription.created','customer.subscription.updated','customer.subscription.deleted','invoice.paid','invoice.payment_failed','invoice.voided','invoice.marked_uncollectible','charge.refunded','charge.dispute.created','radar.early_fraud_warning.created'].includes(event.type))return false;
 const object=event.data.object as unknown as {customer?:string|{id:string};charge?:string|{id:string};metadata?:Record<string,string>};
 if(object.metadata?.family==='talent')return true;
 let customer=typeof object.customer==='string'?object.customer:object.customer?.id;
 if(!customer&&object.charge){const id=typeof object.charge==='string'?object.charge:object.charge.id;const charge=await stripe.charges.retrieve(id);customer=typeof charge.customer==='string'?charge.customer:charge.customer?.id;}
 if(!customer)return false;
 const result=await db.from('talent_finance_customers').select('organization_id').eq('stripe_customer_id',customer).maybeSingle();
 if(result.error)throw Error('TALENT_WEBHOOK_ROUTING_UNAVAILABLE');
 return !!result.data;
}
