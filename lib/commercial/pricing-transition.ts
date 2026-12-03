/** Transition guard: Allow new legacy company-seat purchases only with an explicit Stripe Test credential outside production.
 * Existing company customers remain on their existing verified subscription flow.
 * This is not an entitlement grant and never changes renewal or webhook behavior.
 */
export function legacyNewSeatCheckoutPaused(env: Record<string,string|undefined> = process.env): boolean {
 const key = env.STRIPE_SECRET_KEY;
 return env.VERCEL_ENV === 'production' || typeof key !== 'string' || !/^(sk|rk)_test_[A-Za-z0-9]+$/.test(key);
}
