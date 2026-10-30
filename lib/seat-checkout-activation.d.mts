import type Stripe from 'stripe';

export interface PaidSeatOrderSnapshot {
  id: string;
  requester_id: string;
  organization_id: string | null;
  stripe_subscription_id: string | null;
  stripe_customer_id: string | null;
  status: string;
}

export interface PaidSeatContractSnapshot {
  organization_id: string;
  reference: string;
  active: boolean;
}

/** Throws unless the paid Checkout is bound to a persisted active organization. */
export declare function assertPaidSeatCheckoutActivation(
  session: Stripe.Checkout.Session,
  subscription: Stripe.Subscription,
  order: PaidSeatOrderSnapshot | null,
  contract: PaidSeatContractSnapshot | null
): void;
