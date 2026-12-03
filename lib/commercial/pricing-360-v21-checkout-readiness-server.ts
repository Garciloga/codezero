import 'server-only';

import { createAdminSupabase } from '../admin';
import { liveCheckoutConfigured } from './pricing-360-v21-live-checkout.mjs';
import { liveCustomerSetupConfigured } from './pricing-360-v21-live-customer.mjs';

/** Called after the quote page validates the manager and excludes internal organizations. */
export async function getPricingV21CheckoutReadiness(organizationId: string, actorId: string) {
  if (!liveCheckoutConfigured(process.env)) {
    return { liveCheckoutEnabled: false, customerSetupAvailable: false };
  }

  const db = createAdminSupabase();
  const args = { p_org: organizationId, p_actor: actorId };
  const readiness = await db.rpc('pricing_v21_live_checkout_ready', args);
  if (readiness.data === true && !readiness.error) {
    return { liveCheckoutEnabled: true, customerSetupAvailable: false };
  }

  if (!liveCustomerSetupConfigured(process.env)) {
    return { liveCheckoutEnabled: false, customerSetupAvailable: false };
  }

  const setup = await db.rpc('pricing_v21_live_customer_setup_available', args);
  return { liveCheckoutEnabled: false, customerSetupAvailable: setup.data === true && !setup.error };
}
