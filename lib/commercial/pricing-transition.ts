/** Transition guard: do not initiate new legacy company-seat purchases in production or against Stripe Live.
 * Existing company customers remain on their existing verified subscription flow.
 * This is not an entitlement grant and never changes renewal or webhook behavior.
 */
export function legacyNewSeatCheckoutPaused(env: Record<string,string|undefined> = process.env): boolean {
 return env.VERCEL_ENV === 'production' || env.STRIPE_SECRET_KEY?.startsWith('sk_live_') === true;
}
