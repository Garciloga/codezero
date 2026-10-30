/** Post-Stripe confirmation of a paid company-seat Checkout.
 *
 * An RPC returning successfully (or a matching Stripe metadata field) is not
 * evidence that the organization and its contract were actually activated.
 * Fail the webhook so Stripe may retry rather than acknowledging a ghost order.
 */
const idOf=(v)=>typeof v==='string'?v:v?.id??null;

export function assertPaidSeatCheckoutActivation(session,subscription,order,contract){
 const orderId=session?.metadata?.garciloga_seat_order;
 const owner=session?.metadata?.user_id;
 const stripeSubscriptionId=idOf(session?.subscription);
 const customerId=idOf(session?.customer);
 if(!orderId||!owner||!stripeSubscriptionId||!customerId||
    session?.mode!=='subscription'||session?.payment_status!=='paid'||
    session?.client_reference_id!==owner||
    stripeSubscriptionId!==subscription?.id||
    customerId!==idOf(subscription?.customer)||
    session?.livemode!==subscription?.livemode||
    !['active','trialing'].includes(subscription?.status)||
    subscription?.metadata?.user_id!==owner||
    subscription?.metadata?.garciloga_seat_order!==orderId||
    !order||order.id!==orderId||order.requester_id!==owner||
    order.stripe_subscription_id!==stripeSubscriptionId||
    order.stripe_customer_id!==customerId||order.status!=='active'||
    !order.organization_id||!contract||
    contract.organization_id!==order.organization_id||
    contract.reference!==stripeSubscriptionId||contract.active!==true){
   throw Error('SEAT_CHECKOUT_ACTIVATION_NOT_PERSISTED');
 }
}
