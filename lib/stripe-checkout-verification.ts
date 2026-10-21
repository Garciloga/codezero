import type Stripe from 'stripe';
/** Stripe objects retrieved by the server; Checkout metadata alone never grants a plan. */
export function verifiedCheckoutPlan(session:Stripe.Checkout.Session,subscription:Stripe.Subscription,prices:Record<string,string|undefined>){
 const customer=(v:{id:string}|string|null)=>typeof v==='string'?v:v?.id;
 const requested=session.metadata?.plan_name,user=session.metadata?.user_id;
 const mapped=subscription.items.data.map(i=>prices[i.price.id]).filter(Boolean);
 if(session.mode!=='subscription'||session.payment_status!=='paid'||!user||session.client_reference_id!==user||!requested||mapped.length!==1||mapped[0]!==requested||!['starter','pro'].includes(requested)||subscription.status!=='active'||subscription.livemode!==session.livemode||!customer(session.customer)||customer(session.customer)!==customer(subscription.customer)||subscription.metadata?.user_id!==user)throw Error('CHECKOUT_BINDING_INVALID');
 const subId=typeof session.subscription==='string'?session.subscription:session.subscription?.id;
 if(subId!==subscription.id)throw Error('CHECKOUT_BINDING_INVALID');return requested as 'starter'|'pro';
}
