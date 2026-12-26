import "server-only";
import Stripe from "stripe";
import { createAdminSupabase } from "./admin";
import {isPlatformInternalOrganization} from "./platform-internal-server";
import {PUBLIC_TERMS_VERSION} from "./legal-document-version";
import { assertCommercialStripeMode, catalogItem, planChange, sellableNow, stripeLookupKey, validateCombination, type BaseKey, type CurrentItem, type ReadinessFlags, type Selection } from "./commercial-catalog.ts";

export const COMMERCIAL_BILLING_VERSION = "commercial-v1";
type Admin = ReturnType<typeof createAdminSupabase>;

/** Readiness del servidor (las mismas banderas que modular-offers). Por defecto, cerrado. */
export function serverReadiness(env = process.env): ReadinessFlags {
  return { tutor: env.GARCILOGA_READY_TUTOR === "1", customerSuccess: env.GARCILOGA_READY_CUSTOMER_SUCCESS === "1", certificate: env.GARCILOGA_READY_CERTIFICATE === "1" };
}
export const commercialEnabled = (env = process.env) => env.GARCILOGA_COMMERCIAL_V1 === "1";
/** Gracia ante impago: 0 días salvo política aprobada (no se inventa). */
const graceDays = (env = process.env) => Math.min(Math.max(Number.parseInt(env.GARCILOGA_COMMERCIAL_GRACE_DAYS ?? "0", 10) || 0, 0), 30);

export function commercialStripe(env = process.env) {
  const mode = assertCommercialStripeMode(env.STRIPE_SECRET_KEY, env);
  return { stripe: new Stripe(env.STRIPE_SECRET_KEY!), mode };
}

/** Resuelve y verifica el Price de Stripe contra el importe aprobado del catálogo. */
export async function resolveCatalogPrice(stripe: Stripe, key: string) {
  const it = catalogItem(key); if (!it || it.priceCents === null) throw Error(`NOT_SELLABLE:${key}`);
  const { data } = await stripe.prices.list({ lookup_keys: [stripeLookupKey(key)], active: true, limit: 2 });
  if (data.length !== 1) throw Error(`PRICE_NOT_CONFIGURED:${key}`);
  const p = data[0];
  if (p.unit_amount !== it.priceCents || p.currency !== it.currency || p.recurring?.interval !== "month") throw Error(`PRICE_MISMATCH:${key}`);
  return p;
}

export async function organizationBase(admin: Admin, org: string): Promise<BaseKey> {
  const { data } = await admin.from("organization_module_entitlements").select("entitlement_key").eq("organization_id", org).eq("active", true).in("entitlement_key", ["plan_enterprise", "plan_pro", "plan_starter"]);
  const keys = new Set((data ?? []).map(r => r.entitlement_key));
  if (keys.has("plan_enterprise")) return "enterprise";
  if (keys.has("plan_pro")) return "pro";
  if (keys.has("plan_starter")) return "starter";
  const contract = await admin.from("organization_contracts").select("plan_name,active,valid_until").eq("organization_id", org).maybeSingle();
  if (contract.data?.active && new Date(contract.data.valid_until) > new Date()) return contract.data.plan_name as BaseKey;
  return "free";
}

/** Nueva contratación: Checkout en modo subscription. Solo cobra lo que el cliente selecciona y confirma. */
export async function createCommercialCheckout(o: { stripe: Stripe; admin: Admin; org: string; userId: string; email: string | null; selection: Selection[]; appUrl: string; termsAccepted: boolean }) {
  if (o.termsAccepted !== true) throw Error("TERMS_ACCEPTANCE_REQUIRED");
  if(await isPlatformInternalOrganization(o.org))throw Error("INTERNAL_ORG_NO_CHARGE");
  const base = await organizationBase(o.admin, o.org);
  const existing = await o.admin.from("organization_module_subscriptions").select("module_key").eq("organization_id", o.org).eq("source", "stripe").in("status", ["active", "trialing", "past_due", "incomplete"]);
  if ((existing.data ?? []).length) throw Error("USE_CHANGE_FLOW");
  const ops = planChange(base, [], o.selection, serverReadiness());
  const line_items = [];
  for (const op of ops) if (op.op === "add") line_items.push({ price: (await resolveCatalogPrice(o.stripe, op.key)).id, quantity: op.quantity });
  if (!line_items.length) throw Error("EMPTY_SELECTION");
  const metadata = {
    garciloga_billing: COMMERCIAL_BILLING_VERSION,
    organization_id: o.org, requested_by: o.userId,
    terms_version: PUBLIC_TERMS_VERSION,
    terms_acceptance_confirmed: "true",
    terms_acceptance_confirmed_at: new Date().toISOString(),
  };
  return o.stripe.checkout.sessions.create({
    mode: "subscription", line_items, client_reference_id: o.org, customer_email: o.email ?? undefined,
    subscription_data: { metadata }, metadata,
    success_url: `${o.appUrl}/teams/${o.org}/ampliar?checkout=processing`, cancel_url: `${o.appUrl}/teams/${o.org}/ampliar?checkout=cancel`,
  }, { idempotencyKey: `gc-checkout-${o.org}-${o.selection.map(s => `${s.key}x${s.quantity}`).sort().join(".")}-${new Date().toISOString().slice(0, 13)}` });
}

/** Vista previa o aplicación de un cambio sobre una suscripción commercial-v1 existente. */
export async function changeCommercialSubscription(o: { stripe: Stripe; admin: Admin; org: string; target: Selection[]; apply: boolean; termsAccepted: boolean }) {
  if (o.apply && o.termsAccepted !== true) throw Error("TERMS_ACCEPTANCE_REQUIRED");
  if(await isPlatformInternalOrganization(o.org))throw Error("INTERNAL_ORG_NO_CHARGE");
  const rows = await o.admin.from("organization_module_subscriptions").select("module_key,stripe_item_id,stripe_price_id,quantity,stripe_subscription_id").eq("organization_id", o.org).eq("source", "stripe").in("status", ["active", "trialing", "past_due"]);
  if (rows.error) throw rows.error;
  const subs = new Set((rows.data ?? []).map(r => r.stripe_subscription_id)); if (subs.size !== 1) throw Error("NO_SINGLE_SUBSCRIPTION");
  const subscriptionId = [...subs][0]!;
  const current: CurrentItem[] = rows.data!.map(r => ({ key: r.module_key, stripeItemId: r.stripe_item_id!, priceId: r.stripe_price_id!, quantity: r.quantity }));
  const base = await organizationBase(o.admin, o.org);
  const ops = planChange(base, current, o.target, serverReadiness());
  const immediate = ops.filter(x => x.op === "add" || x.op === "seats_up");
  const deferred = ops.filter(x => x.op === "remove" || x.op === "seats_down");
  const preview = immediate.length ? await o.stripe.invoices.createPreview({ subscription: subscriptionId, subscription_details: { proration_behavior: "always_invoice", items: await Promise.all(immediate.map(async x => x.op === "add" ? { price: (await resolveCatalogPrice(o.stripe, x.key)).id, quantity: x.quantity } : { id: x.itemId, quantity: x.quantity })) } }) : null;
  if (!o.apply) return { ops, amountDueNowCents: preview?.amount_due ?? 0, currency: preview?.currency ?? "mxn" };
  const sub = await o.stripe.subscriptions.retrieve(subscriptionId);
  if (sub.metadata?.garciloga_billing !== COMMERCIAL_BILLING_VERSION || sub.metadata?.organization_id !== o.org) throw Error("SUBSCRIPTION_OWNER_MISMATCH");
  if (immediate.length) {
    // pending_if_incomplete: si el pago falla, Stripe no aplica el cambio y no se activan derechos.
    await o.stripe.subscriptions.update(subscriptionId, { proration_behavior: "always_invoice", payment_behavior: "pending_if_incomplete",
      items: await Promise.all(immediate.map(async x => x.op === "add" ? { price: (await resolveCatalogPrice(o.stripe, x.key)).id, quantity: x.quantity } : { id: x.itemId, quantity: x.quantity })) },
      { idempotencyKey: `gc-up-${subscriptionId}-${JSON.stringify(immediate)}` });
  }
  if (deferred.length) {
    const fresh = await o.stripe.subscriptions.retrieve(subscriptionId);
    if (deferred.length === fresh.items.data.length && deferred.every(x => x.op === "remove")) {
      await o.stripe.subscriptions.update(subscriptionId, { cancel_at_period_end: true });
    } else {
      // Bajas/reducciones al final del periodo pagado mediante Subscription Schedule (sin reembolsos ni cargos).
      const schedule = fresh.schedule ? await o.stripe.subscriptionSchedules.retrieve(String(fresh.schedule)) : await o.stripe.subscriptionSchedules.create({ from_subscription: subscriptionId });
      const now = fresh.items.data.map(i => ({ price: i.price.id, quantity: i.quantity ?? 1 }));
      const next = fresh.items.data.flatMap(i => {
        const d = deferred.find(x => x.itemId === i.id);
        if (d?.op === "remove") return [];
        return [{ price: i.price.id, quantity: d?.op === "seats_down" ? d.quantity : i.quantity ?? 1 }];
      });
      const end = Math.min(...fresh.items.data.map(i => i.current_period_end));
      await o.stripe.subscriptionSchedules.update(schedule.id, { end_behavior: "release", phases: [
        { items: now, start_date: schedule.phases[0]?.start_date ?? "now", end_date: end, proration_behavior: "none" },
        { items: next, proration_behavior: "none" },
      ] });
    }
  }
  return { ops, applied: true };
}

/** Webhook: sincroniza ítems de suscripciones commercial-v1. Devuelve false si el evento no es de este flujo. */
export async function syncCommercialEvent(stripe: Stripe, admin: Admin, event: Stripe.Event) {
  let sub: Stripe.Subscription | null = null;
  const obj = event.data.object as { object?: string; metadata?: Record<string, string>; subscription?: string | { id: string } | null; parent?: { subscription_details?: { subscription?: string } } };
  if (obj.object === "subscription") sub = obj.metadata?.garciloga_billing === COMMERCIAL_BILLING_VERSION ? (event.type === "customer.subscription.deleted" ? event.data.object as Stripe.Subscription : await stripe.subscriptions.retrieve((event.data.object as Stripe.Subscription).id)) : null;
  else if (obj.object === "checkout.session" && obj.metadata?.garciloga_billing === COMMERCIAL_BILLING_VERSION && obj.subscription) sub = await stripe.subscriptions.retrieve(typeof obj.subscription === "string" ? obj.subscription : obj.subscription.id);
  else if (obj.object === "invoice") {
    const id = obj.parent?.subscription_details?.subscription ?? (typeof obj.subscription === "string" ? obj.subscription : obj.subscription?.id);
    if (id) { const s = await stripe.subscriptions.retrieve(id); if (s.metadata?.garciloga_billing === COMMERCIAL_BILLING_VERSION) sub = s; }
  }
  if (!sub) return false;
  const org = sub.metadata.organization_id;
  const customer = typeof sub.customer === "string" ? sub.customer : sub.customer.id;
  const deleted = event.type === "customer.subscription.deleted";
  const latest = typeof sub.latest_invoice === "string" ? await stripe.invoices.retrieve(sub.latest_invoice) : sub.latest_invoice;
  // Activo solo con factura pagada: un 'active' sin pago confirmado no concede acceso.
  const confirmedStatus = (s: string) => s === "active" && latest && latest.status !== "paid" ? "incomplete" : s;
  const grace = sub.status === "past_due" && graceDays() > 0 ? new Date(Date.now() + graceDays() * 864e5).toISOString() : null;
  const seen = new Set<string>();
  for (const item of sub.items.data) {
    const key = item.price.lookup_key?.match(/^gc_([a-z0-9_]+)_month$/)?.[1] ?? item.price.metadata?.module_key;
    if (!key || catalogItem(key)?.flow !== "commercial-v1") throw Error(`UNKNOWN_COMMERCIAL_ITEM:${item.price.id}`);
    seen.add(item.id);
    const { error } = await admin.rpc("commercial_apply_stripe_item", {
      p_event_id: seen.size === 1 ? event.id : `${event.id}_${item.id}`, p_event_type: event.type, p_event_created: event.created, p_livemode: event.livemode,
      p_org: org, p_module: key, p_status: deleted ? "canceled" : confirmedStatus(sub.status), p_quantity: item.quantity ?? 1,
      p_customer: customer, p_subscription: sub.id, p_item: item.id, p_price: item.price.id, p_unit_amount: item.price.unit_amount ?? 0,
      p_currency: item.price.currency, p_period_end: new Date(item.current_period_end * 1000).toISOString(),
      p_cancel_at_period_end: sub.cancel_at_period_end, p_grace_until: grace,
    });
    if (error) throw error;
  }
  // Ítems eliminados de la suscripción en Stripe: se cancelan localmente (retira derechos).
  const known = await admin.from("organization_module_subscriptions").select("module_key,stripe_item_id,stripe_price_id,unit_amount_cents,currency,quantity,current_period_end").eq("stripe_subscription_id", sub.id);
  for (const r of known.data ?? []) if (r.stripe_item_id && !seen.has(r.stripe_item_id)) {
    const { error } = await admin.rpc("commercial_apply_stripe_item", { p_event_id: `${event.id}_${r.stripe_item_id}`, p_event_type: event.type, p_event_created: event.created, p_livemode: event.livemode,
      p_org: org, p_module: r.module_key, p_status: "canceled", p_quantity: r.quantity, p_customer: customer, p_subscription: sub.id, p_item: r.stripe_item_id,
      p_price: r.stripe_price_id, p_unit_amount: r.unit_amount_cents, p_currency: r.currency, p_period_end: r.current_period_end, p_cancel_at_period_end: false, p_grace_until: null });
    if (error) throw error;
  }
  return true;
}

/** Guardia de backend reutilizable para rutas de módulos. */
export async function requireModule(supabase: { rpc: (fn: string, args: object) => PromiseLike<{ data: unknown; error: unknown }> }, org: string, entitlement: string) {
  const { data, error } = await supabase.rpc("has_module_access", { p_org: org, p_entitlement: entitlement });
  if (error || data !== true) throw Object.assign(Error("MODULE_NOT_CONTRACTED"), { status: 403 });
}
