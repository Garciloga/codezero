/**
 * Checkout de PRUEBA (Stripe Test Mode) para los planes Garciloga 360° aprobados.
 * Puro: valida y construye los parámetros; el servidor inyecta Stripe y la sesión.
 * Nunca concede derechos: la activación tras el pago es un paso separado (ver
 * `entitlementsForGarciloga360`) que aún no está conectado al webhook.
 */
import { proposedPlan, type ProposedPlanKey } from './plan-layout-catalog.ts';
import { duplicateChargeCheck, type Billing } from './plan-quote.ts';
import { garciloga360LookupKey } from './plan-360-stripe.ts';

export const GARCILOGA_360_CHECKOUT_SCOPE = 'garciloga_360_test' as const;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function garciloga360TestCheckoutEnabled(env: Record<string, string | undefined>) {
  return env.GARCILOGA_360_TEST_CHECKOUT === '1' && typeof env.STRIPE_TEST_SECRET_KEY === 'string' && env.STRIPE_TEST_SECRET_KEY.startsWith('sk_test_');
}

export type CheckoutRequest = { organizationId: string; plan: ProposedPlanKey; billing: Billing; seats: number; requestKey: string; actorId: string; appUrl: string };
export type ExistingSubscription = { plan: string; billing: Billing; seats: number; status: string } | null;

export function validateCheckoutRequest(r: CheckoutRequest, existing: ExistingSubscription): { lookupKey: string; quantity: number } {
  const p = proposedPlan(r.plan);
  if (!p || p.audience !== 'company' || p.monthlyCents <= 0) throw Error('PLAN_NOT_PURCHASABLE');
  if (!UUID.test(r.organizationId) || !UUID.test(r.actorId) || !UUID.test(r.requestKey)) throw Error('INVALID_IDENTIFIERS');
  if (r.billing !== 'monthly' && r.billing !== 'annual') throw Error('INVALID_BILLING');
  if (!Number.isSafeInteger(r.seats) || r.seats < p.minPaidSeats || r.seats > 100000) throw Error('SEATS_BELOW_MINIMUM');
  const url = new URL(r.appUrl);
  if (url.protocol !== 'https:' && !['localhost', '127.0.0.1'].includes(url.hostname)) throw Error('UNSAFE_ORIGIN');
  if (url.pathname !== '/' || url.search || url.hash || url.username || url.password) throw Error('UNSAFE_ORIGIN');
  const dup = duplicateChargeCheck(existing, { plan: r.plan, billing: r.billing, seats: r.seats, idempotencyKey: r.requestKey }, new Set());
  if (!dup.ok) throw Error(dup.reason);
  // Un cambio de plan o de seats sobre una suscripción vigente va por el flujo de cambio, nunca por una compra nueva.
  if (dup.change !== 'new') throw Error('USE_PLAN_CHANGE_FLOW');
  return { lookupKey: garciloga360LookupKey(r.plan, r.billing === 'annual' ? 'year' : 'month'), quantity: r.seats };
}

export function checkoutSessionParams(r: CheckoutRequest, priceId: string, quantity: number) {
  const metadata = { scope: GARCILOGA_360_CHECKOUT_SCOPE, organization_id: r.organizationId, garciloga_360_plan: r.plan, billing: r.billing, seats: String(quantity), actor_id: r.actorId, approval_ref: proposedPlan(r.plan)!.approval.ref };
  const base = r.appUrl.replace(/\/$/, '') + '/teams/' + r.organizationId + '/mi-plan';
  return {
    params: {
      mode: 'subscription' as const,
      line_items: [{ price: priceId, quantity }],
      automatic_tax: { enabled: false },
      metadata, subscription_data: { metadata },
      client_reference_id: r.organizationId,
      success_url: base + '?garciloga360_test=processing',
      cancel_url: base + '?garciloga360_test=cancelled',
    },
    options: { idempotencyKey: 'gc360-test-session-' + r.requestKey },
  };
}

/** Entitlements que concedería una suscripción de prueba pagada. Sin conexión al webhook todavía. */
export function entitlementsForGarciloga360(sub: { status: string; livemode: boolean; metadata: Record<string, string>; quantity: number; periodEnd: number }, nowSec: number) {
  if (sub.livemode) return { grant: false as const, reason: 'LIVE_NOT_ALLOWED' };
  if (sub.metadata.scope !== GARCILOGA_360_CHECKOUT_SCOPE) return { grant: false as const, reason: 'FOREIGN_SUBSCRIPTION' };
  if (!['active', 'trialing'].includes(sub.status) || sub.periodEnd <= nowSec) return { grant: false as const, reason: 'NOT_ACTIVE' };
  const p = proposedPlan(sub.metadata.garciloga_360_plan ?? '');
  if (!p || p.audience !== 'company') return { grant: false as const, reason: 'UNKNOWN_PLAN' };
  return { grant: true as const, plan: p.key, entitlementKey: `plan360_${p.key}`, seatLimit: sub.quantity, modules: [...p.modules], validUntil: new Date(sub.periodEnd * 1000).toISOString() };
}
