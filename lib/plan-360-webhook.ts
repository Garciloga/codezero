/**
 * Sincronización de suscripciones Garciloga 360° de PRUEBA (Stripe Test) hacia la base de datos,
 * reutilizando public.commercial_apply_stripe_item (idempotente por evento) y su recálculo de derechos.
 * Requiere el borrador docs/commercial/sql/DRAFT_20261121_garciloga_360_test_modules.sql aplicado.
 * Rechaza cualquier evento o suscripción en modo real.
 */
import { GARCILOGA_360_CHECKOUT_SCOPE } from './plan-360-checkout.ts';
import { isProposedPlanKey } from './plan-layout-catalog.ts';

type Sub = {
  id: string; status: string; livemode: boolean; customer: string | { id: string }; cancel_at_period_end: boolean;
  metadata: Record<string, string>; latest_invoice?: string | { status?: string | null } | null;
  items: { data: { id: string; quantity?: number | null; current_period_end: number; price: { id: string; lookup_key?: string | null; unit_amount?: number | null; currency: string } }[] };
};
type Event = { id: string; type: string; created: number; livemode: boolean; data: { object: { object?: string; id?: string; metadata?: Record<string, string>; subscription?: string | { id: string } | null } } };
export type StripeLike = { subscriptions: { retrieve(id: string): Promise<Sub> }; invoices: { retrieve(id: string): Promise<{ status?: string | null }> } };
export type AdminLike = { rpc(fn: string, args: Record<string, unknown>): PromiseLike<{ data: unknown; error: unknown }> };

export const moduleKeyForLookup = (lookup: string | null | undefined) => {
  const m = lookup?.match(/^gc360_([a-z0-9_]+)_(month|year)$/);
  return m && isProposedPlanKey(m[1]) ? `plan360_${m[1]}` : null;
};

export async function syncGarciloga360TestEvent(stripe: StripeLike, admin: AdminLike, event: Event): Promise<'ignored' | 'applied'> {
  if (event.livemode) throw Error('LIVE_EVENT_REJECTED');
  const obj = event.data.object;
  const subId = obj.object === 'subscription' ? obj.id : obj.object === 'checkout.session' && obj.subscription ? (typeof obj.subscription === 'string' ? obj.subscription : obj.subscription.id) : null;
  if (!subId || obj.metadata?.scope !== GARCILOGA_360_CHECKOUT_SCOPE) return 'ignored';
  const sub = await stripe.subscriptions.retrieve(subId);
  if (sub.livemode) throw Error('LIVE_SUBSCRIPTION_REJECTED');
  if (sub.metadata.scope !== GARCILOGA_360_CHECKOUT_SCOPE || !sub.metadata.organization_id) return 'ignored';
  const deleted = event.type === 'customer.subscription.deleted';
  const latest = typeof sub.latest_invoice === 'string' ? await stripe.invoices.retrieve(sub.latest_invoice) : sub.latest_invoice ?? null;
  // Activo solo con factura pagada: igual que el flujo commercial-v1.
  const status = deleted ? 'canceled' : sub.status === 'active' && latest?.status !== 'paid' ? 'incomplete' : sub.status;
  const customer = typeof sub.customer === 'string' ? sub.customer : sub.customer.id;
  let n = 0;
  for (const item of sub.items.data) {
    const module = moduleKeyForLookup(item.price.lookup_key);
    if (!module) throw Error('UNKNOWN_GARCILOGA_360_ITEM:' + item.price.id);
    const { error } = await admin.rpc('commercial_apply_stripe_item', {
      p_event_id: n++ === 0 ? event.id : `${event.id}_${item.id}`, p_event_type: event.type, p_event_created: event.created, p_livemode: false,
      p_org: sub.metadata.organization_id, p_module: module, p_status: status, p_quantity: item.quantity ?? 1,
      p_customer: customer, p_subscription: sub.id, p_item: item.id, p_price: item.price.id, p_unit_amount: item.price.unit_amount ?? 0,
      p_currency: item.price.currency, p_period_end: new Date(item.current_period_end * 1000).toISOString(),
      p_cancel_at_period_end: sub.cancel_at_period_end, p_grace_until: null,
    });
    if (error) throw error;
  }
  return 'applied';
}
