import 'server-only';
import Stripe from 'stripe';
import { companyContext } from './company-server';
import { checkoutSessionParams, garciloga360TestCheckoutEnabled, validateCheckoutRequest, GARCILOGA_360_CHECKOUT_SCOPE, type CheckoutRequest, type ExistingSubscription } from './plan-360-checkout.ts';

/**
 * Crea una sesión de Stripe Checkout en TEST MODE para un plan Garciloga 360°.
 * Solo owner/admin de la organización. Aborta si Stripe responde livemode=true.
 * No concede derechos ni escribe en la base de datos.
 */
export async function createGarciloga360TestCheckout(r: Omit<CheckoutRequest, 'actorId'>, stripeFactory: (key: string) => Stripe = k => new Stripe(k)) {
  if (!garciloga360TestCheckoutEnabled(process.env)) throw Error('TEST_CHECKOUT_DISABLED');
  const ctx = await companyContext(r.organizationId);
  if (!ctx || !ctx.manager) throw Error('FORBIDDEN');
  const stripe = stripeFactory(process.env.STRIPE_TEST_SECRET_KEY!);
  if ((await stripe.balance.retrieve()).livemode !== false) throw Error('LIVE_NOT_ALLOWED');
  const subs = await stripe.subscriptions.search({ query: `metadata['organization_id']:'${r.organizationId}' AND metadata['scope']:'${GARCILOGA_360_CHECKOUT_SCOPE}'`, limit: 10 });
  const live = subs.data.find(s => ['active', 'trialing', 'past_due'].includes(s.status));
  const existing: ExistingSubscription = live ? { plan: live.metadata.garciloga_360_plan, billing: live.metadata.billing === 'annual' ? 'annual' : 'monthly', seats: Number(live.metadata.seats), status: live.status } : null;
  const req = { ...r, actorId: ctx.user.id };
  const { lookupKey, quantity } = validateCheckoutRequest(req, existing);
  const prices = await stripe.prices.list({ lookup_keys: [lookupKey], active: true, limit: 2 });
  if (prices.data.length !== 1 || prices.data[0].livemode || prices.data[0].currency !== 'mxn') throw Error('TEST_PRICE_MISSING_OR_AMBIGUOUS');
  const { params, options } = checkoutSessionParams(req, prices.data[0].id, quantity);
  const session = await stripe.checkout.sessions.create(params, options);
  if (!session.url || session.livemode) throw Error('TEST_SESSION_INVALID');
  return { url: session.url, sessionId: session.id, liveCharge: false as const, grantsEntitlements: false as const };
}
