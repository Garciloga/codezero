/**
 * Catálogo comercial centralizado de Garciloga (v1).
 *
 * - NO define precios: cada precio se lee de su fuente aprobada existente
 *   (BASE_PRICES, ADDON_OFFERS, TECHNICAL_ADDON_OFFERS, OPPORTUNITY_MONTHLY_CENTS,
 *   Talent PLANS/SERVICES). Si una fuente no tiene precio aprobado, priceCents=null
 *   y el ítem no es vendible.
 * - NO es fuente de autorización: el acceso se decide en backend/RLS con
 *   organization_module_entitlements (ver migración 20261107090000).
 * - Agregar un módulo = agregar una entrada aquí + una fila en public.commercial_modules
 *   + un Stripe Price con lookup_key = `gc_<key>_<interval>`. No requiere tocar el webhook.
 */
import { ADDON_OFFERS, BASE_PRICES } from "./modular-offers.ts";
import { TECHNICAL_ADDON_OFFERS } from "./technical-addon-offers.ts";
import { OPPORTUNITY_MONTHLY_CENTS } from "./opportunity-pricing.ts";
import { PLANS as TALENT_PLANS, SERVICES as TALENT_SERVICES, subscriptionPrice } from "./talent/finance/catalog.ts";

export const COMMERCIAL_CATALOG_VERSION = "commercial-2026-11-03";
export type Product = "learning" | "company" | "talent" | "opportunities";
export type ItemKind = "base" | "module" | "addon" | "bundle" | "service";
export type Billing = "monthly" | "one_time" | "contract";
export type BaseKey = "free" | "starter" | "pro" | "enterprise";
export type CatalogItem = {
  key: string; product: Product; kind: ItemKind; name: string; billing: Billing;
  priceCents: number | null; currency: "mxn"; priceSource: string;
  seatBased: boolean; minSeats: number; maxSeats: number;
  /** Bases sobre las que puede contratarse. Vacío = independiente. */
  requiresBase: readonly BaseKey[];
  /** Claves que no pueden coexistir en el mismo contrato. */
  excludes: readonly string[];
  /** Derechos de acceso que concede (para paquetes, la unión de sus módulos). */
  entitlements: readonly string[];
  /** Bases que ya lo incluyen sin costo (nunca cobrar dos veces). */
  includedIn: readonly BaseKey[];
  sellable: boolean;
  /** Flujo de cobro dueño del ítem. Los flujos legacy se conservan intactos. */
  flow: "commercial-v1" | "included:enterprise-base" | "legacy:base-checkout" | "legacy:company-seats" | "legacy:organization-contract" | "legacy:talent-finance" | "legacy:opportunities-v1";
  /** Bandera de readiness de lib/modular-offers.ts; sin ella el módulo no se vende. */
  readiness?: "tutor" | "customerSuccess" | "certificate";
};

const PAID: BaseKey[] = ["starter", "pro", "enterprise"];
const item = (x: Partial<CatalogItem> & Pick<CatalogItem, "key" | "product" | "kind" | "name" | "billing" | "priceCents" | "priceSource">): CatalogItem => ({
  currency: "mxn", seatBased: false, minSeats: 1, maxSeats: 1, requiresBase: [], excludes: [],
  entitlements: [x.key], includedIn: [], sellable: x.priceCents !== null, flow: "commercial-v1", ...x,
});

/** Paquetes aprobados existentes: Pro (inclusiones) y paquetes de rutas. */
const ROUTE_BUNDLES = new Set(["routes_three", "routes_all"]);
const FUTURE = new Set(["route_operations", "route_qa", "route_data_bi", "route_product", "route_management", "route_solutions_integrations", "route_enablement", "route_growth"]);

function build(): CatalogItem[] {
  const out: CatalogItem[] = [];
  for (const [key, cents] of Object.entries(BASE_PRICES) as [Exclude<BaseKey, "enterprise">, number][])
    out.push(item({ key: `plan_${key}`, product: "learning", kind: "base", name: `Plan ${key[0].toUpperCase()}${key.slice(1)}`, billing: "monthly", priceCents: cents, priceSource: "lib/modular-offers.ts#BASE_PRICES", flow: "legacy:base-checkout", entitlements: [`plan_${key}`], excludes: ["plan_free", "plan_starter", "plan_pro"].filter(k => k !== `plan_${key}`) }));
  out.push(item({ key: "plan_enterprise", product: "company", kind: "base", name: "Plan Enterprise (contrato)", billing: "contract", priceCents: null, priceSource: "organization_contracts (precio por contrato firmado)", seatBased: true, minSeats: 1, maxSeats: 100000, entitlements: ["plan_enterprise", "company_workspace"], sellable: false, flow: "legacy:organization-contract" }));
  out.push(item({ key: "company_seats", product: "company", kind: "addon", name: "Asientos empresa", billing: "monthly", priceCents: null, priceSource: "lib/billing-currency.ts#monthlyPriceBinding (precio del plan base por asiento)", seatBased: true, minSeats: 5, maxSeats: 100000, requiresBase: ["starter", "pro"], entitlements: ["company_workspace"], sellable: false, flow: "legacy:company-seats" }));
  for (const o of ADDON_OFFERS) {
    const bundle = ROUTE_BUNDLES.has(o.key);
    out.push(item({
      key: o.key, product: "learning", kind: bundle ? "bundle" : o.kind === "one_time" ? "service" : "module", name: o.label,
      billing: o.kind === "one_time" ? "one_time" : "monthly", priceCents: o.cents, priceSource: "lib/modular-offers.ts#ADDON_OFFERS",
      seatBased: o.key === "technical_teams", minSeats: "minimumSeats" in o ? (o as { minimumSeats: number }).minimumSeats : 1,
      maxSeats: o.key === "technical_teams" ? 100000 : 1,
      requiresBase: o.kind === "monthly" ? PAID : [],
      includedIn: o.includedInPro ? ["pro"] : [],
      excludes: o.key === "routes_three" ? ["routes_all"] : o.key === "routes_all" ? ["routes_three"] : [],
      entitlements: o.key === "routes_all" ? ["route_customer_success", ...FUTURE] : o.key === "routes_three" ? ["route_bundle_three"] : [o.key],
      // Rutas futuras: catálogo de descubrimiento, nunca vendibles hasta tener contenido.
      readiness: "readiness" in o ? (o as { readiness: CatalogItem["readiness"] }).readiness : undefined,
      // Sin readiness aprobado (getOfferState=coming_soon) o ruta futura: nunca vendible.
      sellable: !FUTURE.has(o.key) && o.cents > 0 && "readiness" in o,
    }));
  }
  for (const t of TECHNICAL_ADDON_OFFERS) {
    const existing = out.find(x => x.key === t.key);
    if (existing) { existing.priceSource = "lib/technical-addon-offers.ts"; existing.minSeats = t.minimumSeats; existing.sellable = false; } // TECHNICAL_CHECKOUT_ENABLED=false
  }
  // Time Tracking (Clock-In, asistencia y pre-nómina): sin precio aprobado → no vendible en checkout;
  // se activa por contrato (organization_module_subscriptions.source='contract'). Semilla: migración 20261108090000.
  out.push(item({ key: "time_tracking", product: "company", kind: "module", name: "Control de asistencia y Time Tracking", billing: "contract", priceCents: null, priceSource: "Sin precio aprobado (activación por contrato)", sellable: false, entitlements: ["time_tracking"] }));
  // Mercado interno de misiones: incluido en el asiento base Enterprise (decisión de Isaac, 2026-11-15). Sin precio propio,
  // no vendible y fuera del checkout. NO modifica los derechos de plan_enterprise (certificados por QA): el derecho
  // `internal_missions` se deriva del contrato Enterprise vigente mediante una fila source='included'
  // (migración 20261114130000, BORRADOR). El acceso real sigue detrás de CODEZERO_INTERNAL_MISSIONS.
  out.push(item({ key: "internal_missions", product: "company", kind: "module", name: "Mercado interno de misiones", billing: "contract", priceCents: null, priceSource: "Incluido en el asiento base Enterprise (decisión de Isaac 2026-11-15); sin precio propio", sellable: false, entitlements: ["internal_missions"], includedIn: ["enterprise"], flow: "included:enterprise-base" }));
  for (const [key, name] of [["inventory_assets", "Inventory Assets"], ["inventory_operations", "Inventory Operations"]]) {
    out.push(item({
      key, name, product: "company", kind: "module", billing: "contract",
      priceCents: null, priceSource: "Sin precio aprobado", sellable: false,
      seatBased: true, minSeats: 1, maxSeats: 100000, entitlements: [key], flow: "legacy:organization-contract",
    }));
  }
  out.push(item({ key: "service_360", product: "company", kind: "module", name: "Service 360°",
    billing: "contract", priceCents: null, priceSource: "Precio contractual pendiente de aprobación",
    seatBased: true, minSeats: 1, maxSeats: 100000, flow: "legacy:organization-contract" }));
  out.push(item({ key: "opportunities", product: "opportunities", kind: "addon", name: "Oportunidades", billing: "monthly", priceCents: OPPORTUNITY_MONTHLY_CENTS, priceSource: "lib/opportunity-pricing.ts", flow: "legacy:opportunities-v1" }));
  for (const [plan, p] of Object.entries(TALENT_PLANS)) {
    out.push(item({ key: `talent_${plan}`, product: "talent", kind: "bundle", name: p.name, billing: "monthly", priceCents: subscriptionPrice(plan as keyof typeof TALENT_PLANS, "enterprise", "month"), priceSource: "lib/talent/finance/catalog.ts#PLANS.enterprise", seatBased: true, minSeats: 1, maxSeats: p.users, requiresBase: [], excludes: Object.keys(TALENT_PLANS).filter(k => k !== plan).map(k => `talent_${k}`), flow: "legacy:talent-finance", entitlements: ["talent_search", "talent_assessment", "talent_intelligence", `talent_tier_${plan}`] }));
  }
  for (const [key, s] of Object.entries(TALENT_SERVICES))
    out.push(item({ key: `talent_service_${key}`, product: "talent", kind: "service", name: s.name, billing: "one_time", priceCents: s.from ? null : s.cents, priceSource: "lib/talent/finance/catalog.ts#SERVICES", sellable: !s.from, flow: "legacy:talent-finance", entitlements: [`talent_service_${key}`] }));
  return out;
}

export const COMMERCIAL_CATALOG: readonly CatalogItem[] = Object.freeze(build());
export type ReadinessFlags = Partial<Record<NonNullable<CatalogItem["readiness"]>, boolean>>;
/** Vendible por el checkout modular ahora mismo (precio aprobado + flujo nuevo + readiness servidor). */
export function sellableNow(it: CatalogItem, ready: ReadinessFlags) {
  return it.sellable && it.flow === "commercial-v1" && it.billing === "monthly" && (!it.readiness || ready[it.readiness] === true);
}
export const catalogItem = (key: string) => COMMERCIAL_CATALOG.find(x => x.key === key) ?? null;

// ---------- Combinaciones ----------
export type Selection = { key: string; quantity: number };
export function validateCombination(base: BaseKey, selection: readonly Selection[]) {
  const errors: string[] = []; const keys = new Set<string>();
  for (const s of selection) {
    const it = catalogItem(s.key);
    if (!it) { errors.push(`UNKNOWN:${s.key}`); continue; }
    if (keys.has(s.key)) errors.push(`DUPLICATE:${s.key}`); keys.add(s.key);
    if (it.kind === "base") errors.push(`BASE_IN_SELECTION:${s.key}`);
    if (it.requiresBase.length && !it.requiresBase.includes(base)) errors.push(`BASE_REQUIRED:${s.key}`);
    if (it.includedIn.includes(base)) errors.push(`ALREADY_INCLUDED:${s.key}`);
    if (!Number.isSafeInteger(s.quantity) || s.quantity < (it.seatBased ? it.minSeats : 1) || s.quantity > it.maxSeats) errors.push(`QUANTITY:${s.key}`);
  }
  for (const s of selection) for (const ex of catalogItem(s.key)?.excludes ?? []) if (keys.has(ex)) errors.push(`EXCLUDES:${s.key}:${ex}`);
  return { ok: errors.length === 0, errors };
}

// ---------- Estado de suscripción → derechos ----------
export type ContractItem = { key: string; status: string; quantity: number; periodEnd: number; graceUntil?: number | null };
/** Solo estados confirmados por Stripe/contrato conceden acceso. past_due solo dentro de gracia. */
export function itemGrantsAccess(i: ContractItem, nowSec: number) {
  if (["active", "trialing"].includes(i.status)) return i.periodEnd > nowSec;
  if (i.status === "past_due") return !!i.graceUntil && i.graceUntil > nowSec;
  return false; // incomplete, unpaid, canceled, incomplete_expired, paused, expired
}
export function resolveEntitlements(base: BaseKey, items: readonly ContractItem[], nowSec: number, ready: ReadinessFlags = {}) {
  const out = new Map<string, { seats: number; sources: string[] }>();
  const add = (k: string, seats: number, src: string) => { const e = out.get(k) ?? { seats: 0, sources: [] }; e.seats = Math.max(e.seats, seats); e.sources.push(src); out.set(k, e); };
  for (const it of COMMERCIAL_CATALOG) if (it.includedIn.includes(base) && (sellableNow(it, ready) || it.flow === "included:enterprise-base")) for (const e of it.entitlements) add(e, 0, `included:${base}`);
  for (const i of items) {
    const it = catalogItem(i.key); if (!it || !itemGrantsAccess(i, nowSec)) continue;
    for (const e of it.entitlements) add(e, it.seatBased ? i.quantity : 0, i.key);
  }
  return out;
}

// ---------- Cambios: upgrade / downgrade / cancelación ----------
export type CurrentItem = { key: string; stripeItemId: string; priceId: string; quantity: number };
export type ChangeOp =
  | { op: "keep"; key: string; itemId: string }
  | { op: "add"; key: string; quantity: number; proration: "always_invoice"; requiresCustomerConsent: true }
  | { op: "seats_up"; key: string; itemId: string; quantity: number; proration: "always_invoice"; requiresCustomerConsent: true }
  | { op: "seats_down"; key: string; itemId: string; quantity: number; effective: "period_end" }
  | { op: "remove"; key: string; itemId: string; effective: "period_end" };
/**
 * Plan de cambio. Reglas:
 * - Ítems existentes conservan su price (contrato congelado): jamás se re-precian.
 * - Solo se cobra por lo que el cliente agrega explícitamente (add/seats_up).
 * - Bajas y reducciones surten efecto al final del periodo pagado (sin reembolsos automáticos).
 */
export function planChange(base: BaseKey, current: readonly CurrentItem[], target: readonly Selection[], ready: ReadinessFlags = {}): ChangeOp[] {
  const v = validateCombination(base, target); if (!v.ok) throw Error(`INVALID_COMBINATION:${v.errors.join(",")}`);
  const ops: ChangeOp[] = []; const t = new Map(target.map(s => [s.key, s.quantity]));
  for (const c of current) {
    const q = t.get(c.key);
    if (q === undefined) ops.push({ op: "remove", key: c.key, itemId: c.stripeItemId, effective: "period_end" });
    else if (q > c.quantity) ops.push({ op: "seats_up", key: c.key, itemId: c.stripeItemId, quantity: q, proration: "always_invoice", requiresCustomerConsent: true });
    else if (q < c.quantity) ops.push({ op: "seats_down", key: c.key, itemId: c.stripeItemId, quantity: q, effective: "period_end" });
    else ops.push({ op: "keep", key: c.key, itemId: c.stripeItemId });
  }
  for (const s of target) if (!current.some(c => c.key === s.key)) {
    const it = catalogItem(s.key)!; if (!sellableNow(it, ready)) throw Error(`NOT_SELLABLE:${s.key}`);
    ops.push({ op: "add", key: s.key, quantity: s.quantity, proration: "always_invoice", requiresCustomerConsent: true });
  }
  return ops;
}

export const stripeLookupKey = (key: string, interval: "month" | "year" = "month") => `gc_${key}_${interval}`;

/** Fail-closed: solo Stripe Test salvo aprobación explícita del owner para Live. */
export function assertCommercialStripeMode(secretKey: string | undefined, env: Record<string, string | undefined>) {
  if (!secretKey) throw Error("STRIPE_NOT_CONFIGURED");
  if (secretKey.startsWith("sk_test_") || secretKey.startsWith("rk_test_")) return "test" as const;
  if (env.GARCILOGA_COMMERCIAL_LIVE_APPROVED === "1" && env.GARCILOGA_COMMERCIAL_LIVE_APPROVAL_REF) return "live" as const;
  throw Error("LIVE_NOT_APPROVED");
}
