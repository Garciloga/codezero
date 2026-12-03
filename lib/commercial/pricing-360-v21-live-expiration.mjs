import {liveInitialBoundary} from './pricing-360-v21-live-initial.mjs';

const uuid = x => typeof x === 'string' && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(x);
const scope = 'garciloga_pricing_v2_1_live';
const catalogVersion = '2026-11-26-v2.1';

function expiredSession(session) {
  const meta = session?.metadata;
  return typeof session?.id === 'string' && /^cs_live_[A-Za-z0-9]+$/.test(session.id)
    && session.livemode === true && session.mode === 'subscription' && session.status === 'expired'
    && session.payment_status === 'unpaid' && session.invoice === null && session.subscription === null
    && typeof session.customer === 'string' && /^cus_[A-Za-z0-9]+$/.test(session.customer)
    && Number.isSafeInteger(session.expires_at) && session.expires_at > 0
    && meta?.scope === scope && meta.catalog_version === catalogVersion && meta.no_entitlements !== 'true'
    && uuid(meta.organization_id) && uuid(meta.order_id) && session.client_reference_id === meta.order_id
    && ['essential','professional','360'].includes(meta.plan_key);
}

/** Only call after verifying the Stripe webhook signature. */
export async function expireSignedV21Checkout({event,env,stripe,expire}) {
  if (!liveInitialBoundary(env) || event?.livemode !== true) throw Error('V21_LIVE_DISABLED');
  const observed = event.data?.object;
  if (event.type !== 'checkout.session.expired' || !expiredSession(observed)) throw Error('V21_EXPIRATION_INVALID');
  const session = await stripe.checkout.sessions.retrieve(observed.id);
  if (!expiredSession(session) || session.id !== observed.id || session.customer !== observed.customer
    || session.expires_at !== observed.expires_at || session.client_reference_id !== observed.client_reference_id
    || session.metadata.organization_id !== observed.metadata.organization_id
    || session.metadata.plan_key !== observed.metadata.plan_key) throw Error('V21_EXPIRATION_MISMATCH');
  const reference = {
    orderId:session.metadata.order_id,organizationId:session.metadata.organization_id,
    sessionId:session.id,customerId:session.customer,plan:session.metadata.plan_key,expiresAt:session.expires_at,
  };
  const result = await expire(reference);
  if (result?.orderId !== reference.orderId || result?.sessionId !== reference.sessionId
    || !['expired','duplicate'].includes(result?.outcome)) throw Error('V21_EXPIRATION_NOT_COMMITTED');
}
