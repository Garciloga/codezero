/** Protect account ownership when handling signed Stripe events with metadata user IDs. */
export type StripeBoundProfile={
 id:string;status:string;stripe_customer_id:string|null;stripe_subscription_id:string|null;
};
export function canBindPaidCheckout(input:{
 userId:string;referenceId:string|null;customerId:string|null;subscriptionId:string|null;
 profile:StripeBoundProfile|null;
}):boolean {
 const {userId,referenceId,customerId,subscriptionId,profile}=input;
 return !!profile&&profile.status==='active'&&profile.id===userId&&
  !!referenceId&&referenceId===userId&&!!customerId&&!!subscriptionId&&
  (!profile.stripe_customer_id||profile.stripe_customer_id===customerId)&&
  (!profile.stripe_subscription_id||profile.stripe_subscription_id===subscriptionId);
}
