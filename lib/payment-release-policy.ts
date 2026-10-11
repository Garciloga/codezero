/**
 * A Stripe Checkout event is only permission to grant an entitlement if
 * Stripe reports the payment as paid. Completing a Checkout flow is not proof
 * of payment for delayed methods; the later async success event is.
 *
 * Pure logic on purpose: audited in CI without making a Stripe API request.
 */
export function canGrantCheckoutEntitlement(
  eventType: string,
  paymentStatus: string | null | undefined,
): boolean {
  return (
    (eventType === "checkout.session.completed" ||
      eventType === "checkout.session.async_payment_succeeded") &&
    paymentStatus === "paid"
  );
}
