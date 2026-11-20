'use server';
import { headers } from 'next/headers';
import { createGarciloga360TestCheckout } from '../../../../lib/plan-360-checkout-server';
import type { ProposedPlanKey } from '../../../../lib/plan-layout-catalog';
import type { Billing } from '../../../../lib/plan-quote';

/** Stripe TEST MODE only. Returns the Checkout URL or a stable error code; never grants entitlements. */
export async function startGarciloga360TestCheckout(input: { organizationId: string; plan: ProposedPlanKey; billing: Billing; seats: number; requestKey: string }) {
  const h = await headers();
  const host = h.get('x-forwarded-host') ?? h.get('host') ?? '';
  const proto = h.get('x-forwarded-proto') ?? (host.startsWith('localhost') ? 'http' : 'https');
  try {
    const r = await createGarciloga360TestCheckout({ ...input, appUrl: `${proto}://${host}/` });
    return { ok: true as const, url: r.url };
  } catch (e) {
    const code = e instanceof Error && /^[A-Z_]+$/.test(e.message) ? e.message : 'TEST_CHECKOUT_FAILED';
    return { ok: false as const, error: code };
  }
}
